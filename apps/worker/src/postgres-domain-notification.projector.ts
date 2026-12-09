/**
 * ===============================================================
 * DSS Universe
 * Module: Worker notification projection
 * Purpose: Materializes event-time recipient facts with replay-safe retraction.
 * Responsibility: Validates integration envelopes and writes minimal inbox rows.
 * Boundary: Source owners retain current visibility and content decisions.
 * ===============================================================
 */
import type { IntegrationEventJob } from "@dss/jobs";
import type { Pool } from "pg";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Materializes event-time recipients; source visibility is checked when reading. */
export class PostgresDomainNotificationProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    if (event.eventName === "notifications.forum.post.v1") {
      await this.forumPost(event);
    } else if (event.eventName === "notifications.private-message.sent.v1") {
      await this.privateMessage(event);
    } else if (
      event.eventName === "notifications.mention.created.v1" ||
      event.eventName === "notifications.mention.retracted.v1"
    ) {
      await this.commentMention(event);
    } else if (
      event.eventName === "reputation.direct.changed.v1" ||
      event.eventName === "reputation.direct.reversed.v1"
    ) {
      await this.reputationChange(event);
    } else if (event.eventName === "notifications.news.editorial-status.v1") {
      await this.newsEditorial(event);
    } else if (
      event.eventName === "notifications.forum.news-discussion-linked.v1" ||
      event.eventName === "forum.news_discussion.linked.v1" ||
      event.eventName === "forum.news_discussion.unlinked.v1"
    ) {
      await this.forumNewsLink(event);
    }
  }

  private async privateMessage(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    if (
      event.producer !== "dss.api.communications" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "PrivateMessage" ||
      !UUID.test(event.eventId) ||
      !UUID.test(String(event.aggregateId)) ||
      !payload ||
      payload.messageId !== event.aggregateId ||
      !UUID.test(String(payload.conversationId)) ||
      !UUID.test(String(payload.senderId)) ||
      !UUID.test(String(payload.recipientId)) ||
      payload.senderId === payload.recipientId ||
      event.actorId !== payload.senderId ||
      !Number.isSafeInteger(payload.sequence) ||
      (payload.sequence as number) <= 0 ||
      !Number.isFinite(new Date(event.occurredAt).getTime())
    )
      throw new Error("Invalid private message notification fact");
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId",
          "actorId", "interactionTargetId", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'DIRECT_MESSAGE',
              'PrivateMessage', message."id", message."senderId", message."conversationId",
              $2::timestamptz AT TIME ZONE 'UTC'
       FROM "private_messages" message
       JOIN "private_conversation_states" state
         ON state."conversationId" = message."conversationId" AND state."userId" = $3
       JOIN "users" recipient ON recipient."id" = state."userId"
       WHERE message."id" = $4 AND message."conversationId" = $5
         AND message."senderId" = $6 AND message."sequence" = $7
         AND message."purgedAt" IS NULL AND message."sequence" > state."deletedThroughSequence"
         AND recipient."status" = 'ACTIVE' AND NOT state."muted"
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('DIRECT_MESSAGES'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = message."senderId")
               OR (block."blockerId" = message."senderId" AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.occurredAt,
        payload.recipientId,
        event.aggregateId,
        payload.conversationId,
        payload.senderId,
        payload.sequence,
      ],
    );
  }

  private async forumNewsLink(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    const unlinked = event.eventName === "forum.news_discussion.unlinked.v1";
    const relinked = event.eventName === "forum.news_discussion.linked.v1";
    if (
      payload &&
      (unlinked || relinked) &&
      !Object.hasOwn(payload, "linkedAt")
    )
      return;
    if (
      event.producer !== "dss.api.forum" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ForumTopic" ||
      !UUID.test(event.eventId) ||
      !UUID.test(String(event.aggregateId)) ||
      !payload ||
      payload.topicId !== event.aggregateId ||
      !UUID.test(String(payload.articleId)) ||
      !UUID.test(String(event.actorId)) ||
      typeof payload.linkedAt !== "string" ||
      !Number.isFinite(new Date(payload.linkedAt).getTime()) ||
      !Number.isFinite(new Date(event.occurredAt).getTime())
    )
      throw new Error("Invalid Forum News discussion notification fact");
    if (unlinked) {
      await this.pool.query(
        `UPDATE "domain_notifications" SET "retractedAt" = $4::timestamptz AT TIME ZONE 'UTC'
         WHERE "kind" = 'FORUM_NEWS_LINK' AND "sourceType" = 'ForumTopic'
           AND "sourceId" = $1 AND "newsArticleId" = $2
           AND "sourceActivatedAt" = $3::timestamptz AT TIME ZONE 'UTC'
           AND "retractedAt" IS NULL`,
        [
          event.aggregateId,
          payload.articleId,
          payload.linkedAt,
          event.occurredAt,
        ],
      );
      return;
    }
    if (relinked) {
      if (payload.previousTopicId === null) return;
      if (
        !UUID.test(String(payload.previousTopicId)) ||
        typeof payload.previousLinkedAt !== "string" ||
        !Number.isFinite(new Date(payload.previousLinkedAt).getTime())
      )
        throw new Error("Invalid previous Forum News discussion topic");
      await this.pool.query(
        `UPDATE "domain_notifications" SET "retractedAt" = $4::timestamptz AT TIME ZONE 'UTC'
         WHERE "kind" = 'FORUM_NEWS_LINK' AND "sourceType" = 'ForumTopic'
           AND "sourceId" = $1 AND "newsArticleId" = $2
           AND "sourceActivatedAt" = $3::timestamptz AT TIME ZONE 'UTC'
           AND "retractedAt" IS NULL`,
        [
          payload.previousTopicId,
          payload.articleId,
          payload.previousLinkedAt,
          event.occurredAt,
        ],
      );
      return;
    }
    const ids = payload.recipientIds;
    if (
      !UUID.test(String(payload.authorId)) ||
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > 500 ||
      !ids.every((id) => typeof id === "string" && UUID.test(id))
    )
      throw new Error("Invalid Forum News discussion recipients");
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId",
          "actorId", "newsArticleId", "sourceActivatedAt", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'FORUM_NEWS_LINK',
              'ForumTopic', link."topicId", $2, link."newsArticleId", link."linkedAt",
              $3::timestamptz AT TIME ZONE 'UTC'
       FROM "forum_news_discussions" link
       JOIN "users" recipient ON recipient."id" = ANY($4::text[])
       WHERE link."topicId" = $5 AND link."newsArticleId" = $6
         AND link."linkedAt" = $7::timestamptz AT TIME ZONE 'UTC'
         AND recipient."status" = 'ACTIVE' AND recipient."id" <> $2
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('PUBLISHING_REVIEW'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = $2)
               OR (block."blockerId" = $2 AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.actorId,
        event.occurredAt,
        [...new Set(ids)],
        event.aggregateId,
        payload.articleId,
        payload.linkedAt,
      ],
    );
  }

  private async newsEditorial(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    // Pre-15-2 facts have no immutable decision/recipient snapshot.
    if (
      payload &&
      !Object.hasOwn(payload, "decisionId") &&
      !Object.hasOwn(payload, "recipientIds")
    )
      return;
    const ids = payload?.recipientIds;
    if (
      event.producer !== "dss.api.news" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "NewsArticle" ||
      !UUID.test(event.eventId) ||
      !UUID.test(String(event.aggregateId)) ||
      !payload ||
      payload.articleId !== event.aggregateId ||
      !UUID.test(String(payload.authorId)) ||
      !UUID.test(String(payload.decisionId)) ||
      !["NEWS_REVIEWERS", "AUTHOR"].includes(String(payload.audience)) ||
      typeof payload.action !== "string" ||
      typeof payload.status !== "string" ||
      (payload.action === "SUBMITTED") !==
        (payload.audience === "NEWS_REVIEWERS") ||
      !Array.isArray(ids) ||
      ids.length > 500 ||
      !ids.every((id) => typeof id === "string" && UUID.test(id)) ||
      !UUID.test(String(event.actorId)) ||
      !Number.isFinite(new Date(event.occurredAt).getTime())
    )
      throw new Error("Invalid News editorial notification fact");
    if (ids.length === 0) return;
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId",
          "actorId", "newsArticleId", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'NEWS_EDITORIAL',
              'NewsEditorialDecision', decision."id", decision."actorId",
              article."id", $2::timestamptz AT TIME ZONE 'UTC'
       FROM "news_editorial_decisions" decision
       JOIN "news_articles" article ON article."id" = decision."articleId"
       JOIN "users" recipient ON recipient."id" = ANY($3::text[])
       WHERE decision."id" = $4 AND decision."articleId" = $5
         AND decision."actorId" = $6 AND decision."action"::text = $7
         AND article."authorId" = $8
         AND recipient."status" = 'ACTIVE' AND recipient."id" <> decision."actorId"
         AND ($9 = 'NEWS_REVIEWERS' OR recipient."id" = article."authorId")
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('PUBLISHING_REVIEW'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = decision."actorId")
               OR (block."blockerId" = decision."actorId" AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.occurredAt,
        [...new Set(ids)],
        payload.decisionId,
        event.aggregateId,
        event.actorId,
        payload.action,
        payload.authorId,
        payload.audience,
      ],
    );
  }

  private async reputationChange(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    const reversed = event.eventName === "reputation.direct.reversed.v1";
    if (
      event.producer !== "dss.api.reputation" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ReputationEntry" ||
      !UUID.test(event.eventId) ||
      typeof event.aggregateId !== "string" ||
      !UUID.test(event.aggregateId) ||
      !payload ||
      !UUID.test(String(payload.recipientId)) ||
      !UUID.test(String(event.actorId)) ||
      (payload.value !== 1 && payload.value !== -1) ||
      !Number.isFinite(new Date(event.occurredAt).getTime()) ||
      (reversed
        ? !UUID.test(String(payload.reversesEntryId))
        : Object.hasOwn(payload, "reversesEntryId"))
    )
      throw new Error("Invalid direct Reputation notification fact");
    if (reversed) {
      await this.pool.query(
        `UPDATE "domain_notifications"
         SET "retractedAt" = $3::timestamptz AT TIME ZONE 'UTC'
         WHERE "kind" = 'REPUTATION_CHANGE' AND "sourceType" = 'ReputationEntry'
           AND "sourceId" = $1 AND "recipientId" = $2 AND "retractedAt" IS NULL`,
        [payload.reversesEntryId, payload.recipientId, event.occurredAt],
      );
      return;
    }
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId", "actorId", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'REPUTATION_CHANGE',
              'ReputationEntry', entry."id", entry."actorId",
              $2::timestamptz AT TIME ZONE 'UTC'
       FROM "reputation_entries" entry
       JOIN "users" recipient ON recipient."id" = entry."recipientId"
       WHERE entry."id" = $3 AND entry."recipientId" = $4
         AND entry."actorId" = $5 AND entry."value" = $6
         AND entry."reversesEntryId" IS NULL
         AND NOT EXISTS (SELECT 1 FROM "reputation_entries" reversal
                         WHERE reversal."reversesEntryId" = entry."id")
         AND recipient."status" = 'ACTIVE' AND recipient."id" <> entry."actorId"
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('REPUTATION'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = entry."actorId")
               OR (block."blockerId" = entry."actorId" AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.occurredAt,
        event.aggregateId,
        payload.recipientId,
        event.actorId,
        payload.value,
      ],
    );
  }

  private async commentMention(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    // Earlier mention facts did not carry the activation generation.
    if (payload && !Object.hasOwn(payload, "activatedAt")) return;
    const activatedAt = payload?.activatedAt;
    const retractedAt = payload?.retractedAt;
    if (
      event.producer !== "dss.api.comments" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "Mention" ||
      !UUID.test(event.eventId) ||
      typeof event.aggregateId !== "string" ||
      !UUID.test(event.aggregateId) ||
      !payload ||
      payload.mentionId !== event.aggregateId ||
      ![
        payload.commentId,
        payload.interactionTargetId,
        payload.actorId,
        payload.recipientId,
      ].every((id) => typeof id === "string" && UUID.test(id)) ||
      event.actorId !== payload.actorId ||
      typeof activatedAt !== "string" ||
      !Number.isFinite(new Date(activatedAt).getTime()) ||
      !Number.isFinite(new Date(event.occurredAt).getTime()) ||
      (event.eventName === "notifications.mention.retracted.v1"
        ? typeof retractedAt !== "string" ||
          !Number.isFinite(new Date(retractedAt).getTime())
        : retractedAt !== null)
    )
      throw new Error("Invalid comment mention notification fact");
    if (event.eventName === "notifications.mention.retracted.v1") {
      await this.pool.query(
        `UPDATE "domain_notifications"
         SET "retractedAt" = $3::timestamptz AT TIME ZONE 'UTC'
         WHERE "kind" = 'COMMENT_MENTION' AND "sourceType" = 'Mention'
           AND "sourceId" = $1 AND "sourceActivatedAt" = $2::timestamptz AT TIME ZONE 'UTC'
           AND "retractedAt" IS NULL`,
        [event.aggregateId, activatedAt, retractedAt],
      );
      return;
    }
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId",
          "actorId", "commentId", "interactionTargetId", "sourceActivatedAt", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'COMMENT_MENTION',
              'Mention', mention."id", mention."actorId", mention."commentId",
              mention."interactionTargetId", mention."activatedAt",
              $2::timestamptz AT TIME ZONE 'UTC'
       FROM "mentions" mention
       JOIN "users" recipient ON recipient."id" = mention."recipientId"
       JOIN "comments" comment ON comment."id" = mention."commentId"
       WHERE mention."id" = $3 AND mention."activatedAt" = $4::timestamptz AT TIME ZONE 'UTC'
         AND mention."retractedAt" IS NULL AND comment."deletedAt" IS NULL
         AND mention."recipientId" = $5 AND mention."actorId" = $6
         AND mention."commentId" = $7 AND mention."interactionTargetId" = $8
         AND recipient."status" = 'ACTIVE' AND recipient."id" <> mention."actorId"
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('MENTIONS'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = mention."actorId")
               OR (block."blockerId" = mention."actorId" AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.occurredAt,
        event.aggregateId,
        activatedAt,
        payload.recipientId,
        payload.actorId,
        payload.commentId,
        payload.interactionTargetId,
      ],
    );
  }

  private async forumPost(event: IntegrationEventJob): Promise<void> {
    const payload = event.payload as Record<string, unknown> | null;
    const ids = payload?.recipientIds;
    if (
      event.producer !== "dss.api.forum" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ForumPost" ||
      !UUID.test(event.eventId) ||
      typeof event.aggregateId !== "string" ||
      !UUID.test(event.aggregateId) ||
      !payload ||
      payload.postId !== event.aggregateId ||
      !UUID.test(String(payload.topicId)) ||
      !UUID.test(String(payload.authorId)) ||
      event.actorId !== payload.authorId ||
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > 500 ||
      !ids.every((id) => typeof id === "string" && UUID.test(id)) ||
      !Number.isFinite(new Date(event.occurredAt).getTime())
    ) {
      throw new Error("Invalid Forum subscription notification fact");
    }
    await this.pool.query(
      `INSERT INTO "domain_notifications"
         ("id", "recipientId", "eventId", "kind", "sourceType", "sourceId", "actorId", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1::uuid, 'FORUM_SUBSCRIPTION',
              'ForumPost', $2, $3, $4::timestamptz AT TIME ZONE 'UTC'
       FROM "users" recipient
       WHERE recipient."id" = ANY($5::text[])
         AND recipient."status" = 'ACTIVE'
         AND recipient."id" <> $3
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('SUBSCRIPTIONS'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = $3)
               OR (block."blockerId" = $3 AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "eventId", "kind") DO NOTHING`,
      [
        event.eventId,
        event.aggregateId,
        payload.authorId,
        event.occurredAt,
        [...new Set(ids)],
      ],
    );
  }
}
