/** Reproject one canonical Research Lab review decision without resetting inbox state. */
import { Pool } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";
import { PostgresResearchReviewProjector } from "../../../apps/worker/src/postgres-research-review.projector";

type StoredEvent = {
  id: string;
  eventName: string;
  eventVersion: number;
  eventCategory: string;
  producer: string;
  aggregateType: string | null;
  aggregateId: string | null;
  actorId: string | null;
  payload: unknown;
  occurredAt: Date;
};

const args = process.argv.slice(2);
const eventIndex = args.indexOf("--event-id");
const eventId = eventIndex >= 0 ? args[eventIndex + 1] : undefined;
const apply = args.includes("--apply");
if (
  !eventId ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    eventId,
  ) ||
  args.length !== (apply ? 3 : 2) ||
  !process.env.DATABASE_URL
) {
  throw new Error(
    "Usage: DATABASE_URL=... tsx tools/agent-helpers/research-lab/repair-review-notifications.mts --event-id UUID [--apply]",
  );
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  const result = await pool.query<StoredEvent>(
    `SELECT "id", "eventName", "eventVersion", "eventCategory", "producer",
            "aggregateType", "aggregateId", "actorId", "payload", "occurredAt"
     FROM "outbox_events" WHERE "id" = $1`,
    [eventId],
  );
  const row = result.rows[0];
  if (
    !row ||
    row.producer !== "dss.api.research-lab" ||
    ![
      "research-lab.revision.published.v1",
      "research-lab.revision.changes_requested.v1",
      "research-lab.revision.rejected.v1",
    ].includes(row.eventName)
  ) {
    throw new Error("Canonical Research Lab review decision not found.");
  }
  const before = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM "research_review_notifications"
     WHERE "decisionEventId" = $1`,
    [eventId],
  );
  const event: IntegrationEventJob = {
    eventId: row.id,
    eventName: row.eventName,
    eventVersion: row.eventVersion,
    category: row.eventCategory,
    producer: row.producer,
    ...(row.aggregateType ? { aggregateType: row.aggregateType } : {}),
    ...(row.aggregateId ? { aggregateId: row.aggregateId } : {}),
    ...(row.actorId ? { actorId: row.actorId } : {}),
    payload: row.payload,
    occurredAt: row.occurredAt.toISOString(),
  };
  if (apply) await new PostgresResearchReviewProjector(pool).project(event);
  const after = apply
    ? await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM "research_review_notifications"
         WHERE "decisionEventId" = $1`,
        [eventId],
      )
    : before;
  process.stdout.write(
    JSON.stringify({
      eventId,
      eventName: row.eventName,
      pageId: row.aggregateId,
      mode: apply ? "applied" : "dry-run",
      notificationsBefore: Number(before.rows[0]?.count ?? 0),
      notificationsAfter: Number(after.rows[0]?.count ?? 0),
    }) + "\n",
  );
} finally {
  await pool.end();
}
