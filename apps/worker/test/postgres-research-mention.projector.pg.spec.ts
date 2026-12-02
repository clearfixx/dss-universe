import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";
import { PostgresResearchMentionProjector } from "../src/postgres-research-mention.projector";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("Research Lab publication mentions (PostgreSQL)", () => {
  const schema = `worker_research_mention_${randomUUID().replaceAll("-", "")}`;
  const author = randomUUID();
  const recipient = randomUUID();
  const muted = randomUUID();
  const blocked = randomUUID();
  const inactive = randomUUID();
  let admin: Pool;
  let pool: Pool;
  let projector: PostgresResearchMentionProjector;

  const event = (id: string, ids?: string[]): IntegrationEventJob => ({
    eventId: id,
    eventName: "research-lab.publication.qualify.v1",
    eventVersion: 1,
    category: "integration",
    producer: "dss.api.research-lab",
    actorId: author,
    aggregateType: "ResearchPage",
    aggregateId: "page",
    payload: {
      factId: id,
      pageId: "page",
      sourceRevisionId: "revision",
      sourceAuthorId: author,
      action: "QUALIFY",
      ...(ids ? { mentionedUserIds: ids } : {}),
      document: "private document must not enter notifications",
    },
    occurredAt: "2026-12-02T09:00:00.000Z",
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
    await pool.query(`CREATE TYPE "NotificationCategory" AS ENUM ('MENTIONS')`);
    await pool.query(
      `CREATE TABLE "users" ("id" TEXT PRIMARY KEY, "status" TEXT NOT NULL)`,
    );
    await pool.query(`CREATE TABLE "user_notification_preferences" (
      "userId" TEXT PRIMARY KEY, "inAppCategories" "NotificationCategory"[] NOT NULL
    )`);
    await pool.query(`CREATE TABLE "user_blocks" (
      "blockerId" TEXT, "blockedId" TEXT, "deletedAt" TIMESTAMP(3)
    )`);
    await pool.query(`CREATE TABLE "research_mention_notifications" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT NOT NULL,
      "pageId" TEXT NOT NULL, "factId" TEXT NOT NULL,
      "sourceRevisionId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
      "occurredAt" TIMESTAMP(3) NOT NULL,
      UNIQUE ("recipientId", "factId")
    )`);
    for (const id of [author, recipient, muted, blocked, inactive])
      await pool.query(`INSERT INTO "users" VALUES ($1, $2)`, [
        id,
        id === inactive ? "SUSPENDED" : "ACTIVE",
      ]);
    await pool.query(
      `INSERT INTO "user_notification_preferences" VALUES ($1, ARRAY[]::"NotificationCategory"[])`,
      [muted],
    );
    await pool.query(`INSERT INTO "user_blocks" VALUES ($1, $2, NULL)`, [
      blocked,
      author,
    ]);
    projector = new PostgresResearchMentionProjector(pool);
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it("projects only eligible recipients once and ignores historical facts", async () => {
    await projector.project(event("legacy"));
    await projector.project(
      event("fact", [recipient, recipient, muted, blocked, inactive, author]),
    );
    await projector.project(event("fact", [recipient]));
    const rows = await pool.query<{
      recipientId: string;
      factId: string;
      actorId: string;
    }>(`SELECT "recipientId", "factId", "actorId"
      FROM "research_mention_notifications"`);
    expect(rows.rows).toEqual([
      { recipientId: recipient, factId: "fact", actorId: author },
    ]);
    expect(JSON.stringify(rows.rows)).not.toContain("private document");
    await expect(
      projector.project({ ...event("bad", [recipient]), aggregateId: "other" }),
    ).rejects.toThrow("Invalid Research Lab mention fact");
  });
});
