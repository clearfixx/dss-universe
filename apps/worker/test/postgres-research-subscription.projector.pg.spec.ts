import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";
import { PostgresResearchSubscriptionProjector } from "../src/postgres-research-subscription.projector";

const databaseUrl = process.env.DATABASE_URL;
const databaseDescribe = databaseUrl ? describe : describe.skip;

databaseDescribe("Research Lab subscription notifications (PostgreSQL)", () => {
  const schema = `worker_subscription_${randomUUID().replaceAll("-", "")}`;
  let admin: Pool;
  let pool: Pool;
  let projector: PostgresResearchSubscriptionProjector;
  const pageId = "page-1";
  const occurredAt = (sequence: number) => `2026-12-01T00:00:0${sequence}.000Z`;
  const event = (
    sequence: number,
    action: "QUALIFY" | "WITHDRAW",
  ): IntegrationEventJob => ({
    eventId: `fact-${sequence}`,
    eventName: `research-lab.publication.${action.toLowerCase()}.v1`,
    eventVersion: 1,
    category: "integration",
    producer: "dss.api.research-lab",
    actorId: "guardian",
    aggregateType: "ResearchPage",
    aggregateId: pageId,
    payload: {
      factId: `fact-${sequence}`,
      pageId,
      sequence,
      action,
      sourceAuthorId: "author",
      subscriptionTargets: {
        categoryIds: ["category"],
        manualIds: ["manual"],
        collectionIds: ["collection"],
        technologyIds: ["technology"],
      },
      document: "private content must not enter notifications",
    },
    occurredAt: occurredAt(sequence),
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
      `CREATE TYPE "NotificationCategory" AS ENUM ('SUBSCRIPTIONS')`,
    );
    await pool.query(`CREATE TABLE "research_subscription_notification_cursors" (
      "pageId" TEXT PRIMARY KEY, "sequence" INTEGER NOT NULL,
      "factId" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
    )`);
    await pool.query(`CREATE TABLE "research_subscription_notifications" (
      "id" UUID PRIMARY KEY, "recipientId" TEXT NOT NULL,
      "pageId" TEXT NOT NULL, "factId" TEXT NOT NULL,
      "occurredAt" TIMESTAMP(3) NOT NULL, "retractedAt" TIMESTAMP(3),
      UNIQUE ("recipientId", "factId")
    )`);
    await pool.query(`CREATE TABLE "research_pages" (
      "id" TEXT PRIMARY KEY, "primaryCategoryId" TEXT
    )`);
    for (const [table, key] of [
      ["research_page_categories", "categoryId"],
      ["research_manual_chapters", "manualId"],
      ["research_collection_items", "collectionId"],
      ["research_page_technologies", "technologyId"],
    ])
      await pool.query(
        `CREATE TABLE "${table}" ("pageId" TEXT, "${key}" TEXT)`,
      );
    await pool.query(`CREATE TABLE "research_subscriptions" (
      "subscriberId" TEXT, "targetType" TEXT, "targetId" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL
    )`);
    await pool.query(`CREATE TABLE "user_notification_preferences" (
      "userId" TEXT PRIMARY KEY,
      "inAppCategories" "NotificationCategory"[] NOT NULL
    )`);
    await pool.query(
      `INSERT INTO "research_pages" ("id", "primaryCategoryId") VALUES ($1, 'category')`,
      [pageId],
    );
    for (const [table, key, id] of [
      ["research_manual_chapters", "manualId", "manual"],
      ["research_collection_items", "collectionId", "collection"],
      ["research_page_technologies", "technologyId", "technology"],
    ])
      await pool.query(
        `INSERT INTO "${table}" ("pageId", "${key}") VALUES ($1, $2)`,
        [pageId, id],
      );
    for (const [recipient, type, target] of [
      ["page-reader", "PAGE", pageId],
      ["page-reader", "CATEGORY", "category"],
      ["category-reader", "CATEGORY", "category"],
      ["manual-reader", "MANUAL", "manual"],
      ["collection-reader", "COLLECTION", "collection"],
      ["technology-reader", "TECHNOLOGY", "technology"],
      ["author-reader", "AUTHOR", "author"],
      ["muted", "PAGE", pageId],
      ["late", "PAGE", pageId],
      ["author", "PAGE", pageId],
      ["guardian", "PAGE", pageId],
    ])
      await pool.query(
        `INSERT INTO "research_subscriptions"
           ("subscriberId", "targetType", "targetId", "createdAt")
         VALUES ($1, $2, $3, $4)`,
        [
          recipient,
          type,
          target,
          recipient === "late"
            ? new Date("2026-12-01T00:00:05.000Z")
            : new Date("2026-11-30T00:00:00.000Z"),
        ],
      );
    await pool.query(
      `INSERT INTO "user_notification_preferences" ("userId", "inAppCategories")
       VALUES ('muted', ARRAY[]::"NotificationCategory"[])`,
    );
    projector = new PostgresResearchSubscriptionProjector(pool);
  });

  afterAll(async () => {
    await pool?.end();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it("deduplicates six targets, respects preferences, and retracts in sequence", async () => {
    await pool.query(`DELETE FROM "research_manual_chapters"`);
    await pool.query(`DELETE FROM "research_collection_items"`);
    await pool.query(`DELETE FROM "research_page_technologies"`);
    await projector.project(event(2, "QUALIFY"));
    await projector.project(event(2, "QUALIFY"));
    await projector.project(event(1, "QUALIFY"));
    const first = await pool.query<{
      recipientId: string;
      factId: string;
      retractedAt: Date | null;
    }>(`SELECT "recipientId", "factId", "retractedAt"
        FROM "research_subscription_notifications" ORDER BY "recipientId"`);
    expect(first.rows).toEqual(
      [
        "author-reader",
        "category-reader",
        "collection-reader",
        "manual-reader",
        "page-reader",
        "technology-reader",
      ].map((recipientId) => ({
        recipientId,
        factId: "fact-2",
        retractedAt: null,
      })),
    );
    expect(JSON.stringify(first.rows)).not.toContain("private content");
    await projector.project(event(3, "WITHDRAW"));
    await projector.project(event(2, "QUALIFY"));
    expect(
      (
        await pool.query(`SELECT 1 FROM "research_subscription_notifications"
        WHERE "retractedAt" IS NULL`)
      ).rowCount,
    ).toBe(0);
    await projector.project({
      ...event(6, "QUALIFY"),
      eventName: "research-lab.publication.requalify.v1",
    });
    expect(
      (
        await pool.query(`SELECT 1 FROM "research_subscription_notifications"
        WHERE "factId" = 'fact-6' AND "recipientId" = 'late'`)
      ).rowCount,
    ).toBe(1);
    expect(
      (
        await pool.query(`SELECT 1 FROM "research_subscription_notifications"
        WHERE "factId" = 'fact-6' AND "retractedAt" IS NULL`)
      ).rowCount,
    ).toBe(7);
    await expect(
      projector.project({
        ...event(6, "QUALIFY"),
        eventId: "different-fact",
        payload: { ...event(6, "QUALIFY").payload, factId: "different-fact" },
      }),
    ).rejects.toThrow("Conflicting Research Lab publication sequence");
    await expect(
      projector.project({
        ...event(7, "QUALIFY"),
        payload: {
          ...event(7, "QUALIFY").payload,
          subscriptionTargets: { categoryIds: "wrong" },
        },
      }),
    ).rejects.toThrow("Invalid Research Lab subscription target snapshot");
    expect(
      (
        await pool.query(
          `SELECT "sequence" FROM "research_subscription_notification_cursors"
        WHERE "pageId" = $1`,
          [pageId],
        )
      ).rows[0].sequence,
    ).toBe(6);
  });
});
