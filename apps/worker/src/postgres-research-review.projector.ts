import { randomUUID } from "node:crypto";
import type { IntegrationEventJob } from "@dss/jobs";
import type { Pool } from "pg";

const DECISIONS: Readonly<Record<string, string>> = {
  "research-lab.revision.published.v1": "PUBLISHED",
  "research-lab.revision.changes_requested.v1": "CHANGES_REQUESTED",
  "research-lab.revision.rejected.v1": "REJECTED",
};

/** Projects private, ID-only author decisions into the Notifications inbox. */
export class PostgresResearchReviewProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    const kind = DECISIONS[event.eventName];
    if (!kind) return;
    const payload = event.payload as Record<string, unknown> | null;
    // Earlier decisions lacked an event-time recipient. Do not infer one from
    // mutable Research Lab state or notify authors retroactively.
    if (!payload || !Object.hasOwn(payload, "authorId")) return;
    const occurredAt = new Date(event.occurredAt);
    if (
      event.producer !== "dss.api.research-lab" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ResearchPage" ||
      payload.pageId !== event.aggregateId ||
      typeof payload.revisionId !== "string" ||
      payload.revisionId.length === 0 ||
      typeof payload.authorId !== "string" ||
      payload.authorId.length === 0 ||
      !Number.isFinite(occurredAt.getTime())
    )
      throw new Error("Invalid Research Lab review decision event");
    if (payload.authorId === event.actorId) return;

    await this.pool.query(
      `INSERT INTO "research_review_notifications"
         ("id", "recipientId", "pageId", "revisionId", "decisionEventId",
          "actorId", "kind", "occurredAt")
       SELECT $1, $2, $3, $4, $5, $6, $7, $8::timestamptz AT TIME ZONE 'UTC'
       WHERE EXISTS (SELECT 1 FROM "users" WHERE "id" = $2)
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = $2
             AND NOT ('PUBLISHING_REVIEW'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
       ON CONFLICT ("recipientId", "decisionEventId") DO NOTHING`,
      [
        randomUUID(),
        payload.authorId,
        event.aggregateId,
        payload.revisionId,
        event.eventId,
        event.actorId,
        kind,
        event.occurredAt,
      ],
    );
  }
}
