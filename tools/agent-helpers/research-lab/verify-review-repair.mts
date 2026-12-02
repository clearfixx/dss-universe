import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
const url = new URL(databaseUrl);
if (
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
  url.pathname !== "/dss_test" ||
  url.username !== "dss_test"
)
  throw new Error("Expected the disposable loopback dss_test database.");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const schema = `research_repair_${randomUUID().replaceAll("-", "")}`;
const eventId = randomUUID();
const admin = new Pool({ connectionString: databaseUrl });
const scopedUrl = new URL(databaseUrl);
scopedUrl.searchParams.set("options", `-c search_path=${schema},public`);
const pool = new Pool({ connectionString: scopedUrl.toString() });
const run = (apply: boolean) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        resolve(root, "apps/worker/node_modules/tsx/dist/cli.mjs"),
        resolve(
          root,
          "tools/agent-helpers/research-lab/repair-review-notifications.mts",
        ),
        "--event-id",
        eventId,
        ...(apply ? ["--apply"] : []),
      ],
      {
        cwd: root,
        env: { ...process.env, DATABASE_URL: scopedUrl.toString() },
        encoding: "utf8",
      },
    ),
  ) as { notificationsBefore: number; notificationsAfter: number };

try {
  await admin.query(`CREATE SCHEMA "${schema}"`);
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
  await pool.query(`CREATE TABLE "outbox_events" (
    "id" TEXT PRIMARY KEY, "eventName" TEXT NOT NULL,
    "eventVersion" INTEGER NOT NULL, "eventCategory" TEXT NOT NULL,
    "producer" TEXT NOT NULL, "aggregateType" TEXT,
    "aggregateId" TEXT, "actorId" TEXT, "payload" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL
  )`);
  await pool.query(
    `INSERT INTO "users" ("id") VALUES ('author'), ('guardian')`,
  );
  await pool.query(
    `INSERT INTO "outbox_events" VALUES
     ($1, 'research-lab.revision.published.v1', 1, 'integration',
      'dss.api.research-lab', 'ResearchPage', 'page', 'guardian',
      $2::jsonb, '2026-12-02T09:00:00.000Z')`,
    [
      eventId,
      JSON.stringify({
        pageId: "page",
        revisionId: "revision",
        authorId: "author",
      }),
    ],
  );
  const dry = run(false);
  const first = run(true);
  const replay = run(true);
  if (
    dry.notificationsBefore !== 0 ||
    dry.notificationsAfter !== 0 ||
    first.notificationsBefore !== 0 ||
    first.notificationsAfter !== 1 ||
    replay.notificationsBefore !== 1 ||
    replay.notificationsAfter !== 1
  )
    throw new Error("Dry-run or idempotent repair contract failed.");
  process.stdout.write(
    "Research Lab review repair: dry-run and replay passed.\n",
  );
} finally {
  await pool.end();
  await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.end();
}
