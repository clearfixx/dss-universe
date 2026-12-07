/**
 * ===============================================================
 * DSS Universe
 * Module: Worker notification projection tests
 * Purpose: Verifies recipient, replay and retraction behavior in PostgreSQL.
 * Boundary: Uses only the disposable loopback test database.
 * ===============================================================
 */
import { randomUUID } from "node:crypto";
import type { IntegrationEventJob } from "@dss/jobs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresDomainNotificationProjector } from "../src/postgres-domain-notification.projector";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("Forum subscription notifications (PostgreSQL)", () => {
  const schema = `worker_domain_notification_${randomUUID().replaceAll("-", "")}`;
  const author = randomUUID();
  const recipient = randomUUID();
  const muted = randomUUID();
  const blocked = randomUUID();
  const inactive = randomUUID();
  const postId = randomUUID();
  const topicId = randomUUID();
  const mentionId = randomUUID();
  const commentId = randomUUID();
  const interactionTargetId = randomUUID();
  const reputationEntryId = randomUUID();
  const articleId = randomUUID();
  const newsDecisionId = randomUUID();
  let admin: Pool;
  let pool: Pool;
  let projector: PostgresDomainNotificationProjector;

  const event = (
    eventId: string,
    recipientIds: string[],
  ): IntegrationEventJob => ({
    eventId,
    eventName: "notifications.forum.post.v1",
    eventVersion: 1,
    category: "integration",
    producer: "dss.api.forum",
    actorId: author,
    aggregateType: "ForumPost",
    aggregateId: postId,
    payload: { postId, topicId, authorId: author, recipientIds },
    occurredAt: "2026-12-07T10:00:00.000Z",
  });

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.pathname !== "/dss_test" ||
      url.username !== "dss_test"
    )
      throw new Error("Expected the disposable loopback dss_test database.");
    admin = new Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA "${schema}"`);
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema},public`,
    });
    await pool.query(
      `CREATE TYPE "NotificationCategory" AS ENUM ('SUBSCRIPTIONS', 'MENTIONS', 'REPUTATION', 'PUBLISHING_REVIEW', 'DIRECT_MESSAGES')`,
    );
    await pool.query(
      `CREATE TABLE "users" ("id" TEXT PRIMARY KEY, "status" TEXT NOT NULL)`,
    );
    await pool.query(`CREATE TABLE "user_notification_preferences" (
      "userId" TEXT PRIMARY KEY, "inAppCategories" "NotificationCategory"[] NOT NULL
    )`);
    await pool.query(`CREATE TABLE "user_blocks" (
      "blockerId" TEXT, "blockedId" TEXT, "deletedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "domain_notifications" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT NOT NULL,
      "eventId" UUID NOT NULL, "kind" TEXT NOT NULL,
      "sourceType" TEXT NOT NULL, "sourceId" TEXT NOT NULL,
      "actorId" TEXT, "commentId" TEXT, "interactionTargetId" TEXT, "newsArticleId" TEXT,
      "sourceActivatedAt" TIMESTAMP(3), "occurredAt" TIMESTAMP(3) NOT NULL,
      "readAt" TIMESTAMP(3), "retractedAt" TIMESTAMP(3),
      UNIQUE ("recipientId", "eventId", "kind")
    )`);
    await pool.query(
      `CREATE TABLE "comments" ("id" TEXT PRIMARY KEY, "deletedAt" TIMESTAMP(3))`,
    );
    await pool.query(`CREATE TABLE "mentions" (
      "id" TEXT PRIMARY KEY, "recipientId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
      "commentId" TEXT NOT NULL, "interactionTargetId" TEXT NOT NULL,
      "activatedAt" TIMESTAMP(3) NOT NULL, "retractedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "reputation_entries" (
      "id" TEXT PRIMARY KEY, "recipientId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
      "value" INTEGER NOT NULL, "reversesEntryId" TEXT
    )`);
    await pool.query(
      `CREATE TABLE "news_articles" ("id" TEXT PRIMARY KEY, "authorId" TEXT NOT NULL)`,
    );
    await pool.query(`CREATE TABLE "news_editorial_decisions" (
      "id" TEXT PRIMARY KEY, "articleId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
      "action" TEXT NOT NULL
    )`);
    await pool.query(`CREATE TABLE "forum_news_discussions" (
      "newsArticleId" TEXT PRIMARY KEY, "topicId" TEXT NOT NULL,
      "linkedAt" TIMESTAMP(3) NOT NULL
    )`);
    await pool.query(`CREATE TABLE "private_messages" (
      "id" UUID PRIMARY KEY, "conversationId" UUID NOT NULL, "senderId" TEXT NOT NULL,
      "sequence" INTEGER NOT NULL, "purgedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "private_conversation_states" (
      "conversationId" UUID NOT NULL, "userId" TEXT NOT NULL,
      "deletedThroughSequence" INTEGER NOT NULL, "muted" BOOLEAN NOT NULL,
      PRIMARY KEY ("conversationId", "userId")
    )`);
    for (const id of [author, recipient, muted, blocked, inactive]) {
      await pool.query(`INSERT INTO "users" VALUES ($1, $2)`, [
        id,
        id === inactive ? "SUSPENDED" : "ACTIVE",
      ]);
    }
    await pool.query(
      `INSERT INTO "user_notification_preferences" VALUES ($1, ARRAY[]::"NotificationCategory"[])`,
      [muted],
    );
    await pool.query(`INSERT INTO "user_blocks" VALUES ($1, $2, NULL)`, [
      blocked,
      author,
    ]);
    projector = new PostgresDomainNotificationProjector(pool);
    await pool.query(`INSERT INTO "comments" VALUES ($1, NULL)`, [commentId]);
    await pool.query(
      `INSERT INTO "mentions" VALUES ($1, $2, $3, $4, $5, $6::timestamptz AT TIME ZONE 'UTC', NULL)`,
      [
        mentionId,
        recipient,
        author,
        commentId,
        interactionTargetId,
        "2026-12-07T11:00:00.000Z",
      ],
    );
    await pool.query(
      `INSERT INTO "reputation_entries" VALUES ($1, $2, $3, 1, NULL)`,
      [reputationEntryId, recipient, author],
    );
    await pool.query(`INSERT INTO "news_articles" VALUES ($1, $2)`, [
      articleId,
      recipient,
    ]);
    await pool.query(
      `INSERT INTO "news_editorial_decisions" VALUES ($1, $2, $3, 'APPROVED')`,
      [newsDecisionId, articleId, author],
    );
    await pool.query(
      `INSERT INTO "forum_news_discussions" VALUES ($1, $2, $3::timestamptz AT TIME ZONE 'UTC')`,
      [articleId, topicId, "2026-12-07T16:00:00.000Z"],
    );
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it("projects private messages only for the current eligible recipient and replays once", async () => {
    const conversationId = randomUUID();
    const messageId = randomUUID();
    await pool.query(
      `INSERT INTO "private_messages" VALUES ($1, $2, $3, 1, NULL)`,
      [messageId, conversationId, author],
    );
    await pool.query(
      `INSERT INTO "private_conversation_states" VALUES ($1, $2, 0, false)`,
      [conversationId, recipient],
    );
    const fact: IntegrationEventJob = {
      eventId: randomUUID(),
      eventName: "notifications.private-message.sent.v1",
      eventVersion: 1,
      category: "integration",
      producer: "dss.api.communications",
      actorId: author,
      aggregateType: "PrivateMessage",
      aggregateId: messageId,
      payload: {
        messageId,
        conversationId,
        senderId: author,
        recipientId: recipient,
        sequence: 1,
      },
      occurredAt: "2026-12-07T09:00:00.000Z",
    };
    await projector.project(fact);
    await projector.project(fact);
    const rows = await pool.query(
      `SELECT "recipientId", "sourceId", "interactionTargetId" FROM "domain_notifications" WHERE "kind" = 'DIRECT_MESSAGE'`,
    );
    expect(rows.rows).toEqual([
      {
        recipientId: recipient,
        sourceId: messageId,
        interactionTargetId: conversationId,
      },
    ]);
    await pool.query(
      `UPDATE "private_conversation_states" SET "deletedThroughSequence" = 1 WHERE "conversationId" = $1`,
      [conversationId],
    );
    await projector.project({ ...fact, eventId: randomUUID() });
    expect(
      (
        await pool.query(
          `SELECT count(*)::int AS count FROM "domain_notifications" WHERE "kind" = 'DIRECT_MESSAGE'`,
        )
      ).rows[0].count,
    ).toBe(1);
  });

  it("stores only eligible event-time subscribers and preserves reads on replay", async () => {
    const fact = event(randomUUID(), [
      recipient,
      recipient,
      muted,
      blocked,
      inactive,
      author,
    ]);
    await projector.project(fact);
    await pool.query(`UPDATE "domain_notifications" SET "readAt" = now()`);
    await projector.project(fact);
    const rows = await pool.query<{
      recipientId: string;
      sourceId: string;
      readAt: Date;
    }>(
      `SELECT "recipientId", "sourceId", "readAt" FROM "domain_notifications" WHERE "kind" = 'FORUM_SUBSCRIPTION'`,
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].recipientId).toBe(recipient);
    expect(rows.rows[0].sourceId).toBe(postId);
    expect(rows.rows[0].readAt).toBeInstanceOf(Date);
    await expect(
      projector.project({ ...fact, aggregateId: randomUUID() }),
    ).rejects.toThrow("Invalid Forum subscription notification fact");
  });

  it("retracts one comment mention generation without erasing a later remention", async () => {
    const created = (
      eventId: string,
      activatedAt: string,
    ): IntegrationEventJob => ({
      ...event(eventId, [recipient]),
      eventName: "notifications.mention.created.v1",
      producer: "dss.api.comments",
      aggregateType: "Mention",
      aggregateId: mentionId,
      payload: {
        mentionId,
        commentId,
        interactionTargetId,
        actorId: author,
        recipientId: recipient,
        activatedAt,
        retractedAt: null,
      },
      occurredAt: activatedAt,
    });
    const firstTime = "2026-12-07T11:00:00.000Z";
    const secondTime = "2026-12-07T12:00:00.000Z";
    const first = created(randomUUID(), firstTime);
    await projector.project(first);
    const retracted: IntegrationEventJob = {
      ...first,
      eventId: randomUUID(),
      eventName: "notifications.mention.retracted.v1",
      payload: {
        ...(first.payload as object),
        retractedAt: "2026-12-07T11:30:00.000Z",
      },
      occurredAt: "2026-12-07T11:30:00.000Z",
    };
    await pool.query(
      `UPDATE "mentions" SET "retractedAt" = $1::timestamptz AT TIME ZONE 'UTC' WHERE "id" = $2`,
      ["2026-12-07T11:30:00.000Z", mentionId],
    );
    await projector.project(retracted);
    await pool.query(
      `UPDATE "mentions" SET "activatedAt" = $1::timestamptz AT TIME ZONE 'UTC', "retractedAt" = NULL WHERE "id" = $2`,
      [secondTime, mentionId],
    );
    await projector.project(created(randomUUID(), secondTime));
    await projector.project(retracted);
    await projector.project(first);
    const rows = await pool.query<{
      sourceActivatedAt: string;
      retractedAt: Date | null;
    }>(
      `SELECT "sourceActivatedAt"::text AS "sourceActivatedAt", "retractedAt" FROM "domain_notifications"
       WHERE "kind" = 'COMMENT_MENTION' ORDER BY "sourceActivatedAt"`,
    );
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[0].retractedAt).toBeInstanceOf(Date);
    expect(rows.rows[1].retractedAt).toBeNull();
    expect(rows.rows[1].sourceActivatedAt).toMatch(/^2026-12-07 12:00:00/);
  });

  it("projects a direct reputation fact once and hides a reversed entry on replay", async () => {
    const direct: IntegrationEventJob = {
      ...event(randomUUID(), [recipient]),
      eventName: "reputation.direct.changed.v1",
      producer: "dss.api.reputation",
      aggregateType: "ReputationEntry",
      aggregateId: reputationEntryId,
      payload: { recipientId: recipient, value: 1 },
      occurredAt: "2026-12-07T13:00:00.000Z",
    };
    await projector.project(direct);
    await projector.project(direct);
    const current = await pool.query(
      `SELECT "id" FROM "domain_notifications" WHERE "kind" = 'REPUTATION_CHANGE' AND "retractedAt" IS NULL`,
    );
    expect(current.rows).toHaveLength(1);
    await pool.query(
      `INSERT INTO "reputation_entries" VALUES ($1, $2, $3, -1, $4)`,
      [randomUUID(), recipient, author, reputationEntryId],
    );
    await projector.project({
      ...direct,
      eventId: randomUUID(),
      eventName: "reputation.direct.reversed.v1",
      aggregateId: randomUUID(),
      payload: {
        recipientId: recipient,
        value: -1,
        reversesEntryId: reputationEntryId,
      },
      occurredAt: "2026-12-07T14:00:00.000Z",
    });
    await projector.project(direct);
    const reversed = await pool.query(
      `SELECT "id", "retractedAt" FROM "domain_notifications" WHERE "kind" = 'REPUTATION_CHANGE'`,
    );
    expect(reversed.rows).toHaveLength(1);
    expect(reversed.rows[0].retractedAt).toBeInstanceOf(Date);
  });

  it("delivers a News editorial decision only to its author and keeps replay idempotent", async () => {
    const decision: IntegrationEventJob = {
      ...event(randomUUID(), [recipient]),
      eventName: "notifications.news.editorial-status.v1",
      producer: "dss.api.news",
      aggregateType: "NewsArticle",
      aggregateId: articleId,
      payload: {
        articleId,
        authorId: recipient,
        decisionId: newsDecisionId,
        recipientIds: [recipient, muted, blocked],
        audience: "AUTHOR",
        action: "APPROVED",
        status: "APPROVED",
      },
      occurredAt: "2026-12-07T15:00:00.000Z",
    };
    await projector.project(decision);
    await projector.project(decision);
    const rows = await pool.query(
      `SELECT "recipientId", "sourceId", "newsArticleId" FROM "domain_notifications" WHERE "kind" = 'NEWS_EDITORIAL'`,
    );
    expect(rows.rows).toEqual([
      {
        recipientId: recipient,
        sourceId: newsDecisionId,
        newsArticleId: articleId,
      },
    ]);
    await expect(
      projector.project({
        ...decision,
        eventId: randomUUID(),
        payload: {
          articleId,
          authorId: recipient,
          recipientId: recipient,
          audience: "AUTHOR",
          action: "APPROVED",
        },
      }),
    ).resolves.toBeUndefined();
  });

  it("retracts a Forum News link and rejects a stale replay", async () => {
    const linked: IntegrationEventJob = {
      ...event(randomUUID(), [recipient]),
      eventName: "notifications.forum.news-discussion-linked.v1",
      aggregateType: "ForumTopic",
      aggregateId: topicId,
      payload: {
        topicId,
        articleId,
        authorId: recipient,
        linkedAt: "2026-12-07T16:00:00.000Z",
        recipientIds: [recipient, muted, blocked],
      },
      occurredAt: "2026-12-07T16:00:00.000Z",
    };
    await projector.project(linked);
    await projector.project(linked);
    const active = await pool.query(
      `SELECT "recipientId" FROM "domain_notifications" WHERE "kind" = 'FORUM_NEWS_LINK' AND "retractedAt" IS NULL`,
    );
    expect(active.rows).toEqual([{ recipientId: recipient }]);
    await pool.query(
      `DELETE FROM "forum_news_discussions" WHERE "newsArticleId" = $1`,
      [articleId],
    );
    const unlinked: IntegrationEventJob = {
      ...linked,
      eventId: randomUUID(),
      eventName: "forum.news_discussion.unlinked.v1",
      payload: {
        topicId,
        articleId,
        previousTopicId: topicId,
        linkedAt: "2026-12-07T16:00:00.000Z",
      },
      occurredAt: "2026-12-07T17:00:00.000Z",
    };
    await projector.project(unlinked);
    await projector.project(linked);
    const retired = await pool.query(
      `SELECT "retractedAt" FROM "domain_notifications" WHERE "kind" = 'FORUM_NEWS_LINK'`,
    );
    expect(retired.rows).toHaveLength(1);
    expect(retired.rows[0].retractedAt).toBeInstanceOf(Date);
    await pool.query(
      `INSERT INTO "forum_news_discussions" VALUES ($1, $2, $3::timestamptz AT TIME ZONE 'UTC')`,
      [articleId, topicId, "2026-12-07T18:00:00.000Z"],
    );
    await projector.project({
      ...linked,
      eventId: randomUUID(),
      payload: {
        ...(linked.payload as object),
        linkedAt: "2026-12-07T18:00:00.000Z",
      },
      occurredAt: "2026-12-07T18:00:00.000Z",
    });
    await projector.project(unlinked);
    const generations = await pool.query(
      `SELECT "retractedAt" FROM "domain_notifications" WHERE "kind" = 'FORUM_NEWS_LINK' ORDER BY "sourceActivatedAt"`,
    );
    expect(generations.rows).toHaveLength(2);
    expect(generations.rows[1].retractedAt).toBeNull();
  });
});
