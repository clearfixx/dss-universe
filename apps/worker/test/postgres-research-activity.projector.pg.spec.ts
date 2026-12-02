import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";
import { PostgresActivityProjector } from "../src/postgres-activity.projector";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("Research Lab Activity projection (PostgreSQL)", () => {
  const schema = `worker_activity_${randomUUID().replaceAll("-", "")}`;
  let admin: Pool;
  let pool: Pool;
  let projector: PostgresActivityProjector;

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
      `CREATE TYPE "ActivityVisibility" AS ENUM ('PUBLIC', 'MEMBERS', 'PRIVATE')`,
    );
    await pool.query(`CREATE TABLE "activity_entries" (
      "id" TEXT PRIMARY KEY, "sourceEventId" TEXT NOT NULL UNIQUE,
      "actorId" TEXT NOT NULL, "module" TEXT NOT NULL, "action" TEXT NOT NULL,
      "subjectType" TEXT NOT NULL, "subjectId" TEXT NOT NULL,
      "visibility" "ActivityVisibility" NOT NULL, "metadata" JSONB,
      "occurredAt" TIMESTAMP(3) NOT NULL, "retractedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
    )`);
    await pool.query(`CREATE TABLE "activity_research_page_cursors" (
      "pageId" TEXT PRIMARY KEY, "sequence" INTEGER NOT NULL,
      "sourceEventId" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
    )`);
    projector = new PostgresActivityProjector(pool);
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  const event = (
    sequence: number,
    action: "QUALIFY" | "WITHDRAW",
    cause: string,
  ): IntegrationEventJob => ({
    eventId: `fact-${sequence}`,
    eventName:
      action === "QUALIFY" && cause !== "PUBLISHED"
        ? "research-lab.publication.requalify.v1"
        : `research-lab.publication.${action.toLowerCase()}.v1`,
    eventVersion: 1,
    category: "integration",
    producer: "dss.api.research-lab",
    actorId: "guardian",
    aggregateType: "ResearchPage",
    aggregateId: "page-1",
    payload: {
      factId: `fact-${sequence}`,
      pageId: "page-1",
      revisionId: `revision-${sequence}`,
      sourceRevisionId: "source-1",
      sourceAuthorId: "author-1",
      sequence,
      generation: 3,
      action,
      cause,
      document: "private content must not be copied",
    },
    occurredAt: `2026-12-01T00:00:0${sequence}.000Z`,
  });

  it("keeps the latest qualification across out-of-order delivery and replay", async () => {
    await projector.project(event(3, "QUALIFY", "PUBLISHED"));
    await projector.project(event(5, "QUALIFY", "RESTORED"));
    await projector.project(event(4, "WITHDRAW", "ARCHIVED"));
    await projector.project(event(5, "QUALIFY", "RESTORED"));
    const active = await pool.query<{
      sourceEventId: string;
      actorId: string;
      metadata: Record<string, unknown>;
    }>(`SELECT "sourceEventId", "actorId", "metadata" FROM "activity_entries"
        WHERE "subjectId" = 'page-1' AND "retractedAt" IS NULL`);
    expect(active.rows).toEqual([
      {
        sourceEventId: "fact-5",
        actorId: "author-1",
        metadata: {
          factId: "fact-5",
          revisionId: "revision-5",
          sourceRevisionId: "source-1",
          generation: 3,
          cause: "RESTORED",
        },
      },
    ]);
    expect(JSON.stringify(active.rows)).not.toContain("private content");
    expect(
      (
        await pool.query(
          `SELECT 1 FROM "activity_entries" WHERE "subjectId" = 'page-1'`,
        )
      ).rowCount,
    ).toBe(2);
    await projector.project(event(6, "WITHDRAW", "TOMBSTONED"));
    await projector.project(event(3, "QUALIFY", "PUBLISHED"));
    expect(
      (
        await pool.query(
          `SELECT 1 FROM "activity_entries" WHERE "subjectId" = 'page-1' AND "retractedAt" IS NULL`,
        )
      ).rowCount,
    ).toBe(0);
    expect(
      (
        await pool.query<{ sequence: number }>(
          `SELECT "sequence" FROM "activity_research_page_cursors" WHERE "pageId" = 'page-1'`,
        )
      ).rows[0].sequence,
    ).toBe(6);
  });
});
