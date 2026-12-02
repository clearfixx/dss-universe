import type { IntegrationEventJob } from "@dss/jobs";
import type { Pool } from "pg";

const QUALIFY = "research-lab.publication.qualify.v1";
const REQUALIFY = "research-lab.publication.requalify.v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Projects only event-time, ungated mention IDs. Read-time access stays with Research Lab. */
export class PostgresResearchMentionProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    if (event.eventName !== QUALIFY && event.eventName !== REQUALIFY) return;
    const payload = event.payload as Record<string, unknown> | null;
    // Existing publication facts predate mention snapshots. Today's document
    // must never be used to invent historical notifications.
    if (!payload || !Object.hasOwn(payload, "mentionedUserIds")) return;
    const ids = payload.mentionedUserIds;
    const occurredAt = new Date(event.occurredAt);
    if (
      event.producer !== "dss.api.research-lab" ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ResearchPage" ||
      typeof event.aggregateId !== "string" ||
      event.aggregateId.length === 0 ||
      payload.pageId !== event.aggregateId ||
      payload.factId !== event.eventId ||
      payload.action !== "QUALIFY" ||
      typeof payload.sourceRevisionId !== "string" ||
      payload.sourceRevisionId.length === 0 ||
      typeof payload.sourceAuthorId !== "string" ||
      payload.sourceAuthorId.length === 0 ||
      !Array.isArray(ids) ||
      ids.length > 1000 ||
      !ids.every((id) => typeof id === "string" && UUID.test(id)) ||
      !Number.isFinite(occurredAt.getTime())
    )
      throw new Error("Invalid Research Lab mention fact");
    if (ids.length === 0) return;

    await this.pool.query(
      `INSERT INTO "research_mention_notifications"
         ("id", "recipientId", "pageId", "factId", "sourceRevisionId",
          "actorId", "occurredAt")
       SELECT gen_random_uuid(), recipient."id", $1, $2, $3, $4,
              $5::timestamptz AT TIME ZONE 'UTC'
       FROM "users" recipient
       WHERE recipient."id" = ANY($6::text[])
         AND recipient."status" = 'ACTIVE'
         AND recipient."id" <> $4
         AND recipient."id" <> $7
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = recipient."id"
             AND NOT ('MENTIONS'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_blocks" block
           WHERE block."deletedAt" IS NULL
             AND ((block."blockerId" = recipient."id" AND block."blockedId" = $4)
               OR (block."blockerId" = $4 AND block."blockedId" = recipient."id"))
         )
       ON CONFLICT ("recipientId", "factId") DO NOTHING`,
      [
        event.aggregateId,
        event.eventId,
        payload.sourceRevisionId,
        payload.sourceAuthorId,
        event.occurredAt,
        [...new Set(ids)],
        event.actorId ?? "",
      ],
    );
  }
}
