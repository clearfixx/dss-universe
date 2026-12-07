import type { IntegrationEventJob } from "@dss/jobs";
import type { Pool } from "pg";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Materializes event-time recipients; source visibility is checked when reading. */
export class PostgresDomainNotificationProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    if (event.eventName === "notifications.forum.post.v1") {
      await this.forumPost(event);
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
    }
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
