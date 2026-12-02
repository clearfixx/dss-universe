/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Activity Worker
 * 📄 File: apps/worker/src/postgres-activity.projector.ts
 *
 * 🎯 Purpose:
 * Builds the privacy-safe Activity read model from integration events.
 *
 * 🧠 Responsibilities:
 * • projects supported versioned events idempotently;
 * • retracts feed entries when their source content is tombstoned;
 * • ignores unrelated events without coupling their producers.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { IntegrationEventJob } from "@dss/jobs";

const WALL_POST_CREATED_EVENT = "users.profile-wall.post-created.v1";
const WALL_POST_RETRACTED_EVENT = "users.profile-wall.post-retracted.v1";
const NEWS_PUBLISHED_EVENT = "news.article.published.v1";
const RESEARCH_PRODUCER = "dss.api.research-lab";
const RESEARCH_QUALIFY_EVENT = "research-lab.publication.qualify.v1";
const RESEARCH_REQUALIFY_EVENT = "research-lab.publication.requalify.v1";
const RESEARCH_WITHDRAW_EVENT = "research-lab.publication.withdraw.v1";
const FORUM_PRODUCER = "dss.api.forum";
/**
 * Forum entries are always MEMBERS-level; Activity additionally asks Forum at
 * read time whether the viewer may still see each topic or post.
 */
const FORUM_EVENTS: Readonly<
  Record<string, { action: string; subjectType: string; subject: string }>
> = {
  "forum.topic.created.v1": {
    action: "FORUM_TOPIC_CREATED",
    subjectType: "ForumTopic",
    subject: "aggregate",
  },
  "forum.post.created.v1": {
    action: "FORUM_REPLY_CREATED",
    subjectType: "ForumPost",
    subject: "aggregate",
  },
  "forum.answer.accepted.v1": {
    action: "FORUM_ANSWER_ACCEPTED",
    subjectType: "ForumPost",
    subject: "postId",
  },
};

export class PostgresActivityProjector {
  constructor(private readonly pool: Pool) {}

  async project(event: IntegrationEventJob): Promise<void> {
    if (event.eventName === WALL_POST_CREATED_EVENT) {
      await this.projectWallPost(event);
      return;
    }
    if (event.eventName === WALL_POST_RETRACTED_EVENT) {
      await this.retractWallPost(event);
      return;
    }
    if (event.eventName === NEWS_PUBLISHED_EVENT) {
      await this.projectPublishedNews(event);
      return;
    }
    if (
      event.eventName === RESEARCH_QUALIFY_EVENT ||
      event.eventName === RESEARCH_REQUALIFY_EVENT ||
      event.eventName === RESEARCH_WITHDRAW_EVENT
    ) {
      await this.projectResearchPublication(event);
      return;
    }
    if (Object.hasOwn(FORUM_EVENTS, event.eventName)) {
      await this.projectForum(event, FORUM_EVENTS[event.eventName]);
    }
  }

  private async projectResearchPublication(
    event: IntegrationEventJob,
  ): Promise<void> {
    const payload = this.payload(event.payload);
    const pageId = this.optionalString(payload.pageId);
    const revisionId = this.optionalString(payload.revisionId);
    const sourceRevisionId = this.optionalString(payload.sourceRevisionId);
    // V1 facts emitted before sourceAuthorId was added retain the publisher actor.
    const sourceAuthorId =
      this.optionalString(payload.sourceAuthorId) ?? event.actorId;
    const cause = this.optionalString(payload.cause);
    const action =
      event.eventName === RESEARCH_WITHDRAW_EVENT ? "WITHDRAW" : "QUALIFY";
    const sequence = payload.sequence;
    const generation = payload.generation;
    if (
      event.producer !== RESEARCH_PRODUCER ||
      event.category !== "integration" ||
      event.eventVersion !== 1 ||
      event.aggregateType !== "ResearchPage" ||
      !pageId ||
      pageId !== event.aggregateId ||
      payload.factId !== event.eventId ||
      payload.action !== action ||
      !revisionId ||
      !sourceRevisionId ||
      !sourceAuthorId ||
      !cause ||
      !Number.isSafeInteger(sequence) ||
      Number(sequence) < 1 ||
      !Number.isSafeInteger(generation) ||
      Number(generation) < 0
    )
      throw new Error("Invalid Research Lab publication activity event.");

    const client = await this.pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      try {
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
          [`activity-research:${pageId}`],
        );
        const cursor = await client.query<{ sequence: number }>(
          'SELECT "sequence" FROM "activity_research_page_cursors" WHERE "pageId" = $1',
          [pageId],
        );
        if ((cursor.rows?.[0]?.sequence ?? 0) < Number(sequence)) {
          await client.query(
            `UPDATE "activity_entries" SET "retractedAt" = $1::timestamptz AT TIME ZONE 'UTC', "updatedAt" = NOW()
             WHERE "subjectType" = 'ResearchPage' AND "subjectId" = $2 AND "retractedAt" IS NULL`,
            [event.occurredAt, pageId],
          );
          if (action === "QUALIFY") {
            await client.query(
              `INSERT INTO "activity_entries"
               ("id", "sourceEventId", "actorId", "module", "action",
                "subjectType", "subjectId", "visibility", "metadata",
                "occurredAt", "createdAt", "updatedAt")
               VALUES ($1, $2, $3, 'RESEARCH_LAB', $4, 'ResearchPage', $5,
                       'PUBLIC', $6::jsonb, $7::timestamptz AT TIME ZONE 'UTC', NOW(), NOW())
               ON CONFLICT ("sourceEventId") DO NOTHING`,
              [
                randomUUID(),
                event.eventId,
                sourceAuthorId,
                cause === "RESTORED"
                  ? "RESEARCH_PAGE_RESTORED"
                  : cause === "ROLLED_BACK"
                    ? "RESEARCH_PAGE_ROLLED_BACK"
                    : "RESEARCH_PAGE_PUBLISHED",
                pageId,
                JSON.stringify({
                  factId: event.eventId,
                  revisionId,
                  sourceRevisionId,
                  generation,
                  cause,
                }),
                event.occurredAt,
              ],
            );
          }
          await client.query(
            `INSERT INTO "activity_research_page_cursors" ("pageId", "sequence", "sourceEventId", "updatedAt")
             VALUES ($1, $2, $3, NOW())
             ON CONFLICT ("pageId") DO UPDATE SET "sequence" = EXCLUDED."sequence",
               "sourceEventId" = EXCLUDED."sourceEventId", "updatedAt" = NOW()
             WHERE "activity_research_page_cursors"."sequence" < EXCLUDED."sequence"`,
            [pageId, sequence, event.eventId],
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          discard = true;
        }
        throw error;
      }
    } finally {
      client.release(discard);
    }
  }

  private async projectForum(
    event: IntegrationEventJob,
    mapping: { action: string; subjectType: string; subject: string },
  ): Promise<void> {
    if (event.producer !== FORUM_PRODUCER || !event.aggregateId) {
      throw new Error("Invalid forum activity event.");
    }
    const payload = this.payload(event.payload);
    const actorId = this.optionalString(payload.authorId);
    const subjectId =
      mapping.subject === "aggregate"
        ? event.aggregateId
        : this.optionalString(payload[mapping.subject]);
    const topicId =
      mapping.subjectType === "ForumTopic"
        ? event.aggregateId
        : this.optionalString(payload.topicId);
    if (!actorId || !subjectId || !topicId) {
      throw new Error("Forum activity metadata is incomplete.");
    }
    await this.pool.query(
      `INSERT INTO "activity_entries"
       ("id", "sourceEventId", "actorId", "module", "action",
        "subjectType", "subjectId", "visibility", "metadata",
        "occurredAt", "createdAt", "updatedAt")
       VALUES (
         $1, $2, $3, 'FORUM', $4, $5, $6, 'MEMBERS', $7::jsonb,
         $8::timestamptz AT TIME ZONE 'UTC', NOW(), NOW()
       )
       ON CONFLICT ("sourceEventId") DO NOTHING`,
      [
        randomUUID(),
        event.eventId,
        actorId,
        mapping.action,
        mapping.subjectType,
        subjectId,
        JSON.stringify({
          topicId,
          title: this.optionalString(payload.title),
          number: typeof payload.number === "number" ? payload.number : null,
        }),
        event.occurredAt,
      ],
    );
  }

  private async projectPublishedNews(
    event: IntegrationEventJob,
  ): Promise<void> {
    if (event.aggregateType !== "NewsArticle" || !event.aggregateId) {
      throw new Error("Invalid published News activity event.");
    }
    const payload = this.payload(event.payload);
    const authorId = this.optionalString(payload.authorId);
    const language = this.optionalString(payload.language);
    const slug = this.optionalString(payload.slug);
    const title = this.optionalString(payload.title);
    if (!authorId || !language || !slug || !title) {
      throw new Error("Published News activity metadata is incomplete.");
    }
    await this.pool.query(
      `INSERT INTO "activity_entries"
       ("id", "sourceEventId", "actorId", "module", "action",
        "subjectType", "subjectId", "visibility", "metadata",
        "occurredAt", "createdAt", "updatedAt")
       VALUES (
         $1, $2, $3, 'NEWS', 'NEWS_ARTICLE_PUBLISHED', $4, $5,
         $6::"ActivityVisibility", $7::jsonb,
         $8::timestamptz AT TIME ZONE 'UTC', NOW(), NOW()
       )
       ON CONFLICT ("sourceEventId") DO NOTHING`,
      [
        randomUUID(),
        event.eventId,
        authorId,
        event.aggregateType,
        event.aggregateId,
        payload.visibility === "MEMBERS" ? "MEMBERS" : "PUBLIC",
        JSON.stringify({
          language,
          slug,
          title,
          categorySlug: this.optionalString(payload.categorySlug),
          tags: this.optionalString(payload.tags),
        }),
        event.occurredAt,
      ],
    );
  }

  private async projectWallPost(event: IntegrationEventJob): Promise<void> {
    if (
      !event.actorId ||
      event.aggregateType !== "UserWallPost" ||
      !event.aggregateId
    ) {
      throw new Error("Invalid profile-wall activity event.");
    }
    const payload = this.payload(event.payload);
    await this.withWallSource(event, async (client) =>
      client.query(
        `INSERT INTO "activity_entries"
       ("id", "sourceEventId", "actorId", "module", "action",
        "subjectType", "subjectId", "visibility", "metadata",
        "occurredAt", "createdAt", "updatedAt", "retractedAt")
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, 'MEMBERS', $8::jsonb,
         $9::timestamptz AT TIME ZONE 'UTC', NOW(), NOW(),
         (SELECT "retractedAt" FROM "activity_retractions"
          WHERE "subjectType" = $6 AND "subjectId" = $7)
       )
       ON CONFLICT ("sourceEventId") DO NOTHING`,
        [
          randomUUID(),
          event.eventId,
          event.actorId,
          "PROFILE",
          "PROFILE_WALL_POST_CREATED",
          event.aggregateType,
          event.aggregateId,
          JSON.stringify({
            profileOwnerId: this.optionalString(payload.profileOwnerId),
            hasImage: payload.hasImage === true,
          }),
          event.occurredAt,
        ],
      ),
    );
  }

  private async retractWallPost(event: IntegrationEventJob): Promise<void> {
    if (event.aggregateType !== "UserWallPost" || !event.aggregateId) {
      throw new Error("Invalid profile-wall retraction event.");
    }
    await this.withWallSource(event, async (client) => {
      await client.query(
        `INSERT INTO "activity_retractions" ("subjectType", "subjectId", "retractedAt")
         VALUES ($1, $2, $3::timestamptz AT TIME ZONE 'UTC')
         ON CONFLICT ("subjectType", "subjectId") DO UPDATE
         SET "retractedAt" = LEAST("activity_retractions"."retractedAt", EXCLUDED."retractedAt")`,
        [event.aggregateType, event.aggregateId, event.occurredAt],
      );
      await client.query(
        `UPDATE "activity_entries"
       SET "retractedAt" = LEAST(
         "retractedAt", $1::timestamptz AT TIME ZONE 'UTC'
       ), "updatedAt" = NOW()
       WHERE "subjectType" = $2 AND "subjectId" = $3`,
        [event.occurredAt, event.aggregateType, event.aggregateId],
      );
    });
  }

  private async withWallSource(
    event: IntegrationEventJob,
    action: (client: PoolClient) => Promise<unknown>,
  ): Promise<void> {
    const client = await this.pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      try {
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
          [`activity-wall:${event.aggregateType}:${event.aggregateId}`],
        );
        await action(client);
        await client.query("COMMIT");
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // A rollback failure must not replace the projection failure.
          discard = true;
        }
        throw error;
      }
    } finally {
      client.release(discard);
    }
  }

  private payload(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  private optionalString(value: unknown): string | null {
    return typeof value === "string" && value.length > 0 ? value : null;
  }
}

/**
 * 🔭 The projector watches events, not domain tables. No telescope through
 * module walls, please.
 */
