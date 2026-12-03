import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";
import { PostgresResearchReviewProjector } from "../src/postgres-research-review.projector";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("Research Lab review notifications (PostgreSQL)", () => {
  const schema = `worker_review_${randomUUID().replaceAll("-", "")}`;
  let admin: Pool;
  let pool: Pool;
  let projector: PostgresResearchReviewProjector;

  const event = (
    id: string,
    name = "research-lab.revision.published.v1",
    authorId: string | null = "author",
  ): IntegrationEventJob => ({
    eventId: id,
    eventName: name,
    eventVersion: 1,
    category: "integration",
    producer: "dss.api.research-lab",
    actorId: "guardian",
    aggregateType: "ResearchPage",
    aggregateId: "page",
    payload: {
      pageId: "page",
      revisionId: "revision",
      ...(authorId ? { authorId } : {}),
      reason: "private review reason must not be copied",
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
    await pool.query(
      `CREATE TYPE "NotificationCategory" AS ENUM ('PUBLISHING_REVIEW')`,
    );
    await pool.query(`CREATE TABLE "users" ("id" TEXT PRIMARY KEY)`);
    await pool.query(`CREATE TABLE "user_notification_preferences" (
      "userId" TEXT PRIMARY KEY,
      "inAppCategories" "NotificationCategory"[] NOT NULL
    )`);
    await pool.query(`CREATE TABLE "research_review_notifications" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT NOT NULL,
      "pageId" TEXT NOT NULL, "revisionId" TEXT NOT NULL,
      "decisionEventId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
      "kind" TEXT NOT NULL, "occurredAt" TIMESTAMP(3) NOT NULL,
      UNIQUE ("recipientId", "decisionEventId")
    )`);
    await pool.query(
      `INSERT INTO "users" ("id") VALUES ('author'), ('guardian'), ('muted')`,
    );
    await pool.query(
      `INSERT INTO "user_notification_preferences" ("userId", "inAppCategories")
       VALUES ('muted', ARRAY[]::"NotificationCategory"[])`,
    );
    projector = new PostgresResearchReviewProjector(pool);
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it("projects author decisions once, honors preference, and never copies reasons", async () => {
    await projector.project(event("legacy", undefined, null));
    await projector.project(event("published"));
    await projector.project(event("published"));
    await projector.project(
      event("changes", "research-lab.revision.changes_requested.v1"),
    );
    await projector.project(
      event("rejected", "research-lab.revision.rejected.v1"),
    );
    await projector.project(event("muted", undefined, "muted"));
    await projector.project(event("self", undefined, "guardian"));
    const result = await pool.query<{
      recipientId: string;
      decisionEventId: string;
      kind: string;
    }>(`SELECT "recipientId", "decisionEventId", "kind"
        FROM "research_review_notifications" ORDER BY "decisionEventId"`);
    expect(result.rows).toEqual([
      {
        recipientId: "author",
        decisionEventId: "changes",
        kind: "CHANGES_REQUESTED",
      },
      {
        recipientId: "author",
        decisionEventId: "published",
        kind: "PUBLISHED",
      },
      { recipientId: "author", decisionEventId: "rejected", kind: "REJECTED" },
    ]);
    expect(JSON.stringify(result.rows)).not.toContain("private review reason");
    await expect(
      projector.project({ ...event("bad"), aggregateId: "other" }),
    ).rejects.toThrow("Invalid Research Lab review decision event");
  });
});
