import type { Queue } from "bullmq";
import type {
  IntegrationEventJob,
  OptionalNotificationEmailJob,
} from "@dss/jobs";
import type { Pool } from "pg";

type Candidate = {
  id: string;
  recipientId: string;
  eventId: string;
  notificationId: string;
  sourceType: string;
  sourceId: string;
  category: OptionalNotificationEmailJob["category"];
  templateKey: string;
  templateVersion: number;
  locale: string;
  dueAt: Date;
};

/** Redis jobs reference durable database records and contain no address or body. */
export class OptionalEmailEnqueuer {
  constructor(
    private readonly pool: Pool,
    private readonly queue: Queue<OptionalNotificationEmailJob>,
  ) {}

  async enqueue(event: IntegrationEventJob): Promise<void> {
    if (
      ![
        "notifications.private-message.sent.v1",
        "reputation.direct.changed.v1",
      ].includes(event.eventName)
    )
      return;
    const rows = await this.pool.query<Candidate>(
      `INSERT INTO "optional_email_deliveries"
         ("id", "recipientId", "eventId", "notificationId", "sourceType", "sourceId", "category",
          "templateKey", "templateVersion", "locale", "dueAt", "updatedAt")
       SELECT gen_random_uuid(), notification."recipientId", notification."eventId",
              notification."id", notification."sourceType", notification."sourceId",
              CASE notification."kind"
                WHEN 'DIRECT_MESSAGE' THEN 'DIRECT_MESSAGES'::"NotificationCategory"
                ELSE 'REPUTATION'::"NotificationCategory" END,
              CASE notification."kind"
                WHEN 'DIRECT_MESSAGE' THEN 'direct-message'
                ELSE 'reputation-change' END,
              1, COALESCE(preferences."emailLocale", 'uk'),
              CASE COALESCE(preferences."digestFrequency"::text, 'OFF')
                WHEN 'DAILY' THEN date_trunc('day', now()) + interval '1 day'
                WHEN 'WEEKLY' THEN date_trunc('week', now()) + interval '1 week'
                ELSE now()
              END, now()
       FROM "domain_notifications" notification
       LEFT JOIN "user_notification_preferences" preferences
         ON preferences."userId" = notification."recipientId"
       WHERE notification."eventId" = $1 AND
         ((notification."kind" = 'DIRECT_MESSAGE' AND notification."sourceType" = 'PrivateMessage')
           OR (notification."kind" = 'REPUTATION_CHANGE' AND notification."sourceType" = 'ReputationEntry'))
         AND notification."retractedAt" IS NULL
       ON CONFLICT ("recipientId", "eventId", "notificationId") DO UPDATE
         SET "id" = "optional_email_deliveries"."id"
       RETURNING "id", "recipientId", "eventId", "notificationId", "sourceType", "sourceId",
         "category"::text AS "category", "templateKey", "templateVersion", "locale", "dueAt"`,
      [event.eventId],
    );
    for (const row of rows.rows) {
      const locale = row.locale === "en" ? "en" : "uk";
      const job: OptionalNotificationEmailJob = {
        deliveryId: row.id,
        recipientId: row.recipientId,
        eventId: row.eventId,
        notificationId: row.notificationId,
        sourceType: row.sourceType,
        sourceId: row.sourceId,
        category: row.category,
        templateKey: row.templateKey,
        templateVersion: row.templateVersion,
        locale,
        idempotencyKey: `${row.recipientId}:${row.eventId}:${row.notificationId}`,
      };
      await this.queue.add("deliver-optional-email.v1", job, {
        jobId: row.notificationId,
        delay: Math.max(0, row.dueAt.getTime() - Date.now()),
        attempts: 5,
        backoff: { type: "exponential", delay: 60_000 },
        removeOnComplete: true,
        removeOnFail: { age: 30 * 24 * 60 * 60 },
      });
    }
  }
}
