import { randomUUID } from "node:crypto";
import type { Queue } from "bullmq";
import type { OptionalNotificationEmailJob } from "@dss/jobs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OptionalEmailEnqueuer } from "../src/optional-email.enqueue";
import { createOptionalEmailProcessor } from "../src/optional-email.processor";
import { cleanupOptionalEmailHistory } from "../src/optional-email-maintenance";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("optional email delivery (PostgreSQL)", () => {
  const schema = `worker_optional_email_${randomUUID().replaceAll("-", "")}`;
  const sender = randomUUID();
  const recipient = randomUUID();
  const conversationId = randomUUID();
  let admin: Pool;
  let pool: Pool;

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
      `CREATE TYPE "NotificationCategory" AS ENUM ('DIRECT_MESSAGES', 'REPUTATION')`,
    );
    await pool.query(
      `CREATE TYPE "NotificationDigestFrequency" AS ENUM ('OFF', 'DAILY', 'WEEKLY')`,
    );
    await pool.query(
      `CREATE TYPE "OptionalEmailDeliveryState" AS ENUM ('PENDING', 'SENT', 'SKIPPED', 'FAILED')`,
    );
    await pool.query(
      `CREATE TABLE "users" ("id" TEXT PRIMARY KEY, "email" TEXT, "status" TEXT, "emailVerifiedAt" TIMESTAMP(3))`,
    );
    await pool.query(`CREATE TABLE "user_notification_preferences" (
      "userId" TEXT PRIMARY KEY, "emailEnabled" BOOLEAN NOT NULL,
      "emailCategories" "NotificationCategory"[] NOT NULL,
      "digestFrequency" "NotificationDigestFrequency" NOT NULL,
      "emailLocale" TEXT NOT NULL
    )`);
    await pool.query(
      `CREATE TABLE "user_blocks" ("blockerId" TEXT, "blockedId" TEXT, "deletedAt" TIMESTAMP(3))`,
    );
    await pool.query(`CREATE TABLE "private_messages" (
      "id" UUID PRIMARY KEY, "conversationId" UUID NOT NULL,
      "senderId" TEXT NOT NULL, "sequence" INTEGER NOT NULL, "purgedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "private_conversation_states" (
      "conversationId" UUID, "userId" TEXT, "deletedThroughSequence" INTEGER NOT NULL,
      "muted" BOOLEAN NOT NULL, PRIMARY KEY ("conversationId", "userId")
    )`);
    await pool.query(`CREATE TABLE "reputation_entries" (
      "id" TEXT PRIMARY KEY, "actorId" TEXT, "recipientId" TEXT,
      "reversesEntryId" TEXT
    )`);
    await pool.query(`CREATE TABLE "domain_notifications" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT, "eventId" UUID,
      "kind" TEXT, "sourceType" TEXT, "sourceId" TEXT,
      "actorId" TEXT, "retractedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "optional_email_deliveries" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT, "eventId" UUID,
      "notificationId" UUID, "sourceType" TEXT, "sourceId" TEXT,
      "category" "NotificationCategory", "templateKey" TEXT,
      "templateVersion" INTEGER, "locale" TEXT, "state" "OptionalEmailDeliveryState" DEFAULT 'PENDING',
      "attempts" INTEGER DEFAULT 0, "lastErrorClass" TEXT, "dueAt" TIMESTAMP(3),
      "deliveredAt" TIMESTAMP(3), "failedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) DEFAULT now(), "updatedAt" TIMESTAMP(3),
      UNIQUE ("recipientId", "eventId", "notificationId")
    )`);
    await pool.query(`CREATE TABLE "optional_email_attempts" (
      "id" UUID PRIMARY KEY, "deliveryId" UUID, "attempt" INTEGER,
      "state" "OptionalEmailDeliveryState", "errorClass" TEXT, "createdAt" TIMESTAMP(3) DEFAULT now(),
      UNIQUE ("deliveryId", "attempt")
    )`);
    await pool.query(`CREATE TABLE "optional_email_maintenance_runs" (
      "id" UUID PRIMARY KEY, "deletedAttempts" INTEGER DEFAULT 0,
      "deletedDeliveries" INTEGER DEFAULT 0, "failureClass" TEXT,
      "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3)
    )`);
    await pool.query(
      `INSERT INTO "users" VALUES ($1, 'sender@dss.test', 'ACTIVE', now()),
      ($2, 'recipient@dss.test', 'ACTIVE', now())`,
      [sender, recipient],
    );
    await pool.query(
      `INSERT INTO "user_notification_preferences" VALUES
      ($1, true, ARRAY['DIRECT_MESSAGES']::"NotificationCategory"[], 'OFF', 'uk')`,
      [recipient],
    );
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  async function candidate() {
    const messageId = randomUUID();
    const eventId = randomUUID();
    const notificationId = randomUUID();
    await pool.query(
      `INSERT INTO "private_messages" VALUES ($1, $2, $3, 1, NULL)`,
      [messageId, conversationId, sender],
    );
    await pool.query(
      `INSERT INTO "private_conversation_states" VALUES ($1, $2, 0, false) ON CONFLICT DO NOTHING`,
      [conversationId, recipient],
    );
    await pool.query(
      `INSERT INTO "domain_notifications" VALUES ($1, $2, $3, 'DIRECT_MESSAGE', 'PrivateMessage', $4, $5, NULL)`,
      [notificationId, recipient, eventId, messageId, sender],
    );
    const add = vi.fn().mockResolvedValue(undefined);
    const enqueuer = new OptionalEmailEnqueuer(pool, {
      add,
    } as unknown as Queue<OptionalNotificationEmailJob>);
    await enqueuer.enqueue({
      eventId,
      eventName: "notifications.private-message.sent.v1",
      eventVersion: 1,
      category: "integration",
      producer: "dss.api.communications",
      aggregateType: "PrivateMessage",
      aggregateId: messageId,
      payload: {},
      occurredAt: new Date().toISOString(),
    });
    const job = add.mock.calls[0][1] as OptionalNotificationEmailJob;
    return { job, messageId };
  }

  it("resolves current address and records one delivery without private content in the job", async () => {
    const { job } = await candidate();
    expect(JSON.stringify(job)).not.toContain("recipient@dss.test");
    const send = vi.fn().mockResolvedValue(undefined);
    const processor = createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    );
    await processor({ data: job });
    await processor({ data: job });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].to).toBe("recipient@dss.test");
    expect(
      (
        await pool.query(
          `SELECT "state", "attempts" FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0],
    ).toEqual({ state: "SENT", attempts: 1 });
    expect(
      (
        await pool.query(
          `SELECT "state" FROM "optional_email_attempts" WHERE "deliveryId" = $1`,
          [job.deliveryId],
        )
      ).rows[0].state,
    ).toBe("SENT");
  });

  it("honors a delivery-time preference change", async () => {
    const { job } = await candidate();
    await pool.query(
      `UPDATE "user_notification_preferences" SET "emailEnabled" = false WHERE "userId" = $1`,
      [recipient],
    );
    const send = vi.fn();
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: job });
    expect(send).not.toHaveBeenCalled();
    expect(
      (
        await pool.query(
          `SELECT "state" FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0].state,
    ).toBe("SKIPPED");
    await pool.query(
      `UPDATE "user_notification_preferences" SET "emailEnabled" = true WHERE "userId" = $1`,
      [recipient],
    );
  });

  it("suppresses a message hidden before SMTP delivery", async () => {
    const { job } = await candidate();
    await pool.query(
      `UPDATE "private_conversation_states" SET "deletedThroughSequence" = 1 WHERE "conversationId" = $1`,
      [conversationId],
    );
    const send = vi.fn();
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: job });
    expect(send).not.toHaveBeenCalled();
    expect(
      (
        await pool.query(
          `SELECT "state" FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0].state,
    ).toBe("SKIPPED");
    await pool.query(
      `UPDATE "private_conversation_states" SET "deletedThroughSequence" = 0 WHERE "conversationId" = $1`,
      [conversationId],
    );
  });

  it("groups due messages into one generic digest", async () => {
    const first = await candidate();
    const second = await candidate();
    const send = vi.fn().mockResolvedValue(undefined);
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: first.job });
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: second.job });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].text).toContain("2 нових сповіщень");
  });

  it("uses the current English locale at delivery time", async () => {
    const { job } = await candidate();
    await pool.query(
      `UPDATE "user_notification_preferences" SET "emailLocale" = 'en' WHERE "userId" = $1`,
      [recipient],
    );
    const send = vi.fn().mockResolvedValue(undefined);
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: job });
    expect(send.mock.calls[0][0].text).toContain(
      "Private messages: you have 1 new notification",
    );
    await pool.query(
      `UPDATE "user_notification_preferences" SET "emailLocale" = 'uk' WHERE "userId" = $1`,
      [recipient],
    );
  });

  it("sends a generic reputation notice and suppresses a reversed source", async () => {
    const entryId = randomUUID();
    const reversalId = randomUUID();
    const eventId = randomUUID();
    const notificationId = randomUUID();
    await pool.query(
      `INSERT INTO "reputation_entries" VALUES ($1, $2, $3, NULL)`,
      [entryId, sender, recipient],
    );
    await pool.query(
      `INSERT INTO "domain_notifications" VALUES ($1, $2, $3, 'REPUTATION_CHANGE', 'ReputationEntry', $4, $5, NULL)`,
      [notificationId, recipient, eventId, entryId, sender],
    );
    await pool.query(
      `UPDATE "user_notification_preferences" SET "emailCategories" = ARRAY['DIRECT_MESSAGES', 'REPUTATION']::"NotificationCategory"[] WHERE "userId" = $1`,
      [recipient],
    );
    const add = vi.fn().mockResolvedValue(undefined);
    await new OptionalEmailEnqueuer(pool, {
      add,
    } as unknown as Queue<OptionalNotificationEmailJob>).enqueue({
      eventId,
      eventName: "reputation.direct.changed.v1",
      eventVersion: 1,
      category: "integration",
      producer: "dss.api.reputation",
      aggregateType: "ReputationEntry",
      aggregateId: entryId,
      payload: {},
      occurredAt: new Date().toISOString(),
    });
    const job = add.mock.calls[0][1] as OptionalNotificationEmailJob;
    expect(job.category).toBe("REPUTATION");
    await pool.query(
      `INSERT INTO "reputation_entries" VALUES ($1, $2, $3, $4)`,
      [reversalId, sender, recipient, entryId],
    );
    const send = vi.fn();
    await createOptionalEmailProcessor(
      pool,
      send,
      "http://localhost:3000",
    )({ data: job });
    expect(send).not.toHaveBeenCalled();
    expect(
      (
        await pool.query(
          `SELECT "state" FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0].state,
    ).toBe("SKIPPED");
  });

  it("sanitizes SMTP failure and keeps a retryable delivery record", async () => {
    const { job } = await candidate();
    const send = vi
      .fn()
      .mockRejectedValue(new Error("secret recipient@dss.test"));
    await expect(
      createOptionalEmailProcessor(
        pool,
        send,
        "http://localhost:3000",
      )({ data: job }),
    ).rejects.toThrow("Optional email delivery failed");
    expect(
      (
        await pool.query(
          `SELECT "state", "attempts", "lastErrorClass" FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0],
    ).toEqual({
      state: "PENDING",
      attempts: 1,
      lastErrorClass: "SMTP_FAILURE",
    });
    expect(
      (
        await pool.query(
          `SELECT "errorClass" FROM "optional_email_attempts" WHERE "deliveryId" = $1`,
          [job.deliveryId],
        )
      ).rows[0].errorClass,
    ).toBe("SMTP_FAILURE");
  });

  it("removes attempts after 90 days and terminal failed deliveries after 30 days", async () => {
    const { job } = await candidate();
    await pool.query(
      `UPDATE "optional_email_deliveries" SET "state" = 'FAILED',
      "failedAt" = now() - interval '31 days', "createdAt" = now() - interval '91 days'
      WHERE "id" = $1`,
      [job.deliveryId],
    );
    await pool.query(
      `INSERT INTO "optional_email_attempts" VALUES
      (gen_random_uuid(), $1, 1, 'FAILED', 'SMTP_FAILURE', now() - interval '91 days')`,
      [job.deliveryId],
    );
    await cleanupOptionalEmailHistory(pool);
    expect(
      (
        await pool.query(
          `SELECT count(*)::int AS count FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0].count,
    ).toBe(0);
    expect(
      (
        await pool.query(
          `SELECT count(*)::int AS count FROM "optional_email_attempts" WHERE "deliveryId" = $1`,
          [job.deliveryId],
        )
      ).rows[0].count,
    ).toBe(0);
    expect(
      (
        await pool.query(
          `SELECT "deletedAttempts", "deletedDeliveries" FROM "optional_email_maintenance_runs" ORDER BY "startedAt" DESC LIMIT 1`,
        )
      ).rows[0],
    ).toEqual({ deletedAttempts: 1, deletedDeliveries: 1 });
  });

  it("preserves recent attempt audit after its failed delivery is purged", async () => {
    const { job } = await candidate();
    await pool.query(
      `UPDATE "optional_email_deliveries" SET "state" = 'FAILED',
      "failedAt" = now() - interval '31 days' WHERE "id" = $1`,
      [job.deliveryId],
    );
    await pool.query(
      `INSERT INTO "optional_email_attempts" ("id", "deliveryId", "attempt", "state", "errorClass")
      VALUES (gen_random_uuid(), $1, 1, 'FAILED', 'SMTP_FAILURE')`,
      [job.deliveryId],
    );
    await cleanupOptionalEmailHistory(pool);
    expect(
      (
        await pool.query(
          `SELECT count(*)::int AS count FROM "optional_email_deliveries" WHERE "id" = $1`,
          [job.deliveryId],
        )
      ).rows[0].count,
    ).toBe(0);
    expect(
      (
        await pool.query(
          `SELECT count(*)::int AS count FROM "optional_email_attempts" WHERE "deliveryId" = $1`,
          [job.deliveryId],
        )
      ).rows[0].count,
    ).toBe(1);
  });
});
