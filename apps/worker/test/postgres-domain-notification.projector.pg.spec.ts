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
      `CREATE TYPE "NotificationCategory" AS ENUM ('SUBSCRIPTIONS', 'MENTIONS', 'REPUTATION')`,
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
      "actorId" TEXT, "commentId" TEXT, "interactionTargetId" TEXT,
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
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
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
      `SELECT "recipientId", "sourceId", "readAt" FROM "domain_notifications"`,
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
});
