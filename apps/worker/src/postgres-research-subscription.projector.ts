import type { IntegrationEventJob } from "@dss/jobs";
import type { Pool, PoolClient } from "pg";

const PRODUCER = "dss.api.research-lab";
const QUALIFY = "research-lab.publication.qualify.v1";
const REQUALIFY = "research-lab.publication.requalify.v1";
const WITHDRAW = "research-lab.publication.withdraw.v1";

type TargetIds = {
  categoryIds: string[];
  manualIds: string[];
  collectionIds: string[];
  technologyIds: string[];
};

/** Idempotent, page-sequenced notification projection from canonical facts. */
export class PostgresResearchSubscriptionProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    if (event.eventName !== QUALIFY && event.eventName !== REQUALIFY && event.eventName !== WITHDRAW) return;
    const payload = event.payload as Record<string, unknown> | null;
    const action = event.eventName === WITHDRAW ? "WITHDRAW" : "QUALIFY";
    const pageId = payload?.pageId;
    const sequence = payload?.sequence;
    const sourceAuthorId = payload?.sourceAuthorId ?? event.actorId;
    const targets = this.targets(payload?.subscriptionTargets);
    const occurredAt = new Date(event.occurredAt);
    if (
      event.producer !== PRODUCER ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ResearchPage" ||
      typeof pageId !== "string" ||
      pageId !== event.aggregateId ||
      payload?.factId !== event.eventId ||
      payload?.action !== action ||
      !Number.isSafeInteger(sequence) ||
      Number(sequence) < 1 ||
      typeof sourceAuthorId !== "string" ||
      sourceAuthorId.length === 0 ||
      !Number.isFinite(occurredAt.getTime())
    )
      throw new Error("Invalid Research Lab publication notification fact");
    if (
      action === "QUALIFY" &&
      payload &&
      Object.hasOwn(payload, "subscriptionTargets") &&
      !targets
    )
      throw new Error("Invalid Research Lab subscription target snapshot");

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const advanced = await client.query(
        `INSERT INTO "research_subscription_notification_cursors"
           ("pageId", "sequence", "factId", "updatedAt")
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT ("pageId") DO UPDATE SET
           "sequence" = EXCLUDED."sequence",
           "factId" = EXCLUDED."factId",
           "updatedAt" = CURRENT_TIMESTAMP
         WHERE "research_subscription_notification_cursors"."sequence" < EXCLUDED."sequence"
         RETURNING "pageId"`,
        [pageId, sequence, event.eventId],
      );
      if (!advanced.rowCount) {
        const current = await client.query<{
          sequence: number;
          factId: string;
        }>(
          `SELECT "sequence", "factId" FROM "research_subscription_notification_cursors"
           WHERE "pageId" = $1`,
          [pageId],
        );
        if (
          current.rows[0]?.sequence === sequence &&
          current.rows[0].factId !== event.eventId
        )
          throw new Error("Conflicting Research Lab publication sequence");
        await client.query("COMMIT");
        return;
      }
      await client.query(
        `UPDATE "research_subscription_notifications"
         SET "retractedAt" = $2
         WHERE "pageId" = $1 AND "retractedAt" IS NULL`,
        [pageId, occurredAt],
      );
      // Facts emitted before notification target snapshots do not retroactively
      // notify subscribers using today's page associations.
      if (action === "QUALIFY" && targets)
        await this.notify(client, {
          pageId,
          factId: event.eventId,
          authorId: sourceAuthorId,
          actorId: event.actorId,
          occurredAt,
          targets,
        });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private async notify(
    client: PoolClient,
    fact: {
      pageId: string;
      factId: string;
      authorId: string;
      actorId: string | undefined;
      occurredAt: Date;
      targets: TargetIds;
    },
  ): Promise<void> {
    await client.query(
      `INSERT INTO "research_subscription_notifications"
        ("id", "recipientId", "pageId", "factId", "occurredAt")
       SELECT gen_random_uuid(), subscribers."subscriberId", $1, $2, $3
       FROM "research_subscriptions" subscribers
       WHERE subscribers."createdAt" <= $3
         AND subscribers."subscriberId" <> $4
         AND subscribers."subscriberId" <> $5
         AND (
           (subscribers."targetType" = 'PAGE' AND subscribers."targetId" = $1) OR
           (subscribers."targetType" = 'AUTHOR' AND subscribers."targetId" = $4) OR
           (subscribers."targetType" = 'CATEGORY' AND subscribers."targetId" = ANY($6::text[])) OR
           (subscribers."targetType" = 'MANUAL' AND subscribers."targetId" = ANY($7::text[])) OR
           (subscribers."targetType" = 'COLLECTION' AND subscribers."targetId" = ANY($8::text[])) OR
           (subscribers."targetType" = 'TECHNOLOGY' AND subscribers."targetId" = ANY($9::text[]))
         )
         AND NOT EXISTS (
           SELECT 1 FROM "user_notification_preferences" preferences
           WHERE preferences."userId" = subscribers."subscriberId"
             AND NOT ('SUBSCRIPTIONS'::"NotificationCategory" = ANY(preferences."inAppCategories"))
         )
       GROUP BY subscribers."subscriberId"
       ON CONFLICT ("recipientId", "factId") DO NOTHING`,
      [
        fact.pageId,
        fact.factId,
        fact.occurredAt,
        fact.authorId,
        fact.actorId ?? "",
        fact.targets.categoryIds,
        fact.targets.manualIds,
        fact.targets.collectionIds,
        fact.targets.technologyIds,
      ],
    );
  }

  private targets(value: unknown): TargetIds | null {
    if (!value || typeof value !== "object") return null;
    const item = value as Record<string, unknown>;
    for (const key of [
      "categoryIds",
      "manualIds",
      "collectionIds",
      "technologyIds",
    ])
      if (
        !Array.isArray(item[key]) ||
        !(item[key] as unknown[]).every((id) => typeof id === "string")
      )
        return null;
    return item as TargetIds;
  }
}
