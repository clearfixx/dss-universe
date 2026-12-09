import type { OptionalNotificationEmailJob } from "@dss/jobs";
import type { Pool } from "pg";
import type { RecoveryMail } from "./password-recovery.processor.js";

type Due = { id: string; attempts: number };
type Eligible = { id: string; email: string; locale: string };
const MAX_ATTEMPTS = 5;

function copy(
  locale: string,
  count: number,
  category: string,
  webUrl: string,
): RecoveryMail {
  const link = new URL("/notifications", webUrl).toString();
  const label =
    category === "DIRECT_MESSAGES"
      ? locale === "en"
        ? "Private messages"
        : "Приватні повідомлення"
      : locale === "en"
        ? "Reputation"
        : "Репутація";
  if (locale === "en")
    return {
      to: "",
      subject: "New DSS Universe notifications",
      text: `${label}: you have ${count} new ${count === 1 ? "notification" : "notifications"}. Open your notifications: ${link}`,
    };
  return {
    to: "",
    subject: "Нові сповіщення DSS Universe",
    text: `${label}: у вас ${count} нових сповіщень. Відкрийте їх: ${link}`,
  };
}

/** Resolves address, preference, block and message visibility at SMTP time. */
export function createOptionalEmailProcessor(
  pool: Pool,
  send: (mail: RecoveryMail) => Promise<unknown>,
  webUrl: string,
) {
  const url = new URL(webUrl);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      ))
  )
    throw new Error("Invalid optional email web URL configuration");
  return async ({
    data,
  }: {
    data: OptionalNotificationEmailJob;
  }): Promise<void> => {
    const direct =
      data.category === "DIRECT_MESSAGES" &&
      data.templateKey === "direct-message";
    const reputation =
      data.category === "REPUTATION" &&
      data.templateKey === "reputation-change";
    if (
      !data.deliveryId ||
      !data.recipientId ||
      !data.notificationId ||
      (!direct && !reputation) ||
      data.templateVersion !== 1
    )
      throw new Error("Invalid optional email job");
    const sourceType = direct ? "PrivateMessage" : "ReputationEntry";
    const kind = direct ? "DIRECT_MESSAGE" : "REPUTATION_CHANGE";
    const sourceProof = direct
      ? `JOIN "private_messages" message ON message."id"::text = delivery."sourceId"
         JOIN "private_conversation_states" state
           ON state."conversationId" = message."conversationId" AND state."userId" = recipient."id"`
      : `JOIN "reputation_entries" entry ON entry."id" = delivery."sourceId"`;
    const sourcePredicate = direct
      ? `AND message."senderId" = notification."actorId" AND message."purgedAt" IS NULL
         AND message."sequence" > state."deletedThroughSequence" AND NOT state."muted"`
      : `AND entry."actorId" = notification."actorId"
         AND entry."recipientId" = recipient."id" AND entry."reversesEntryId" IS NULL
         AND NOT EXISTS (SELECT 1 FROM "reputation_entries" reversal
           WHERE reversal."reversesEntryId" = entry."id")`;
    const client = await pool.connect();
    let failed = false;
    try {
      await client.query("BEGIN");
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        [data.recipientId],
      );
      const due = await client.query<Due>(
        `SELECT "id", "attempts" FROM "optional_email_deliveries"
         WHERE "recipientId" = $1 AND "category" = $2::"NotificationCategory"
           AND "state" = 'PENDING' AND "dueAt" <= now()
         ORDER BY "dueAt", "id" LIMIT 100 FOR UPDATE`,
        [data.recipientId, data.category],
      );
      if (!due.rows.some((row) => row.id === data.deliveryId)) {
        await client.query("COMMIT");
        return;
      }
      const ids = due.rows.map((row) => row.id);
      const eligible = await client.query<Eligible>(
        `SELECT delivery."id", recipient."email", COALESCE(preferences."emailLocale", 'uk') AS "locale"
         FROM "optional_email_deliveries" delivery
         JOIN "domain_notifications" notification ON notification."id" = delivery."notificationId"
         JOIN "users" recipient ON recipient."id" = delivery."recipientId"
         LEFT JOIN "user_notification_preferences" preferences ON preferences."userId" = recipient."id"
         ${sourceProof}
         WHERE delivery."id" = ANY($1::uuid[]) AND delivery."state" = 'PENDING'
           AND delivery."sourceType" = $2
           AND notification."eventId" = delivery."eventId"
           AND notification."kind" = $3 AND notification."sourceType" = $2
           AND notification."sourceId" = delivery."sourceId" AND notification."retractedAt" IS NULL
           AND recipient."status" = 'ACTIVE' AND recipient."emailVerifiedAt" IS NOT NULL
           AND COALESCE(preferences."emailEnabled", true)
           AND ((preferences."userId" IS NULL AND $4::text = ANY(
                 ARRAY['MENTIONS', 'DIRECT_MESSAGES', 'PUBLISHING_REVIEW', 'SUPPORT']::text[]))
             OR (preferences."userId" IS NOT NULL AND $4::"NotificationCategory" = ANY(preferences."emailCategories")))
           ${sourcePredicate}
           AND NOT EXISTS (SELECT 1 FROM "user_blocks" block
             WHERE block."deletedAt" IS NULL
               AND ((block."blockerId" = recipient."id" AND block."blockedId" = notification."actorId")
                 OR (block."blockerId" = notification."actorId" AND block."blockedId" = recipient."id")))`,
        [ids, sourceType, kind, data.category],
      );
      const eligibleIds = eligible.rows.map((row) => row.id);
      const skipped = ids.filter((id) => !eligibleIds.includes(id));
      if (skipped.length)
        await client.query(
          `UPDATE "optional_email_deliveries" SET "state" = 'SKIPPED', "updatedAt" = now() WHERE "id" = ANY($1::uuid[])`,
          [skipped],
        );
      if (!eligible.rows.length) {
        await client.query("COMMIT");
        return;
      }
      const mail = copy(
        eligible.rows[0].locale,
        eligible.rows.length,
        data.category,
        webUrl,
      );
      let smtpFailed = false;
      try {
        await send({ ...mail, to: eligible.rows[0].email });
      } catch {
        smtpFailed = true;
      }
      if (!smtpFailed) {
        await client.query(
          `UPDATE "optional_email_deliveries" SET "state" = 'SENT', "attempts" = "attempts" + 1,
           "deliveredAt" = now(), "updatedAt" = now() WHERE "id" = ANY($1::uuid[])`,
          [eligibleIds],
        );
        await client.query(
          `INSERT INTO "optional_email_attempts" ("id", "deliveryId", "attempt", "state")
           SELECT gen_random_uuid(), "id", "attempts", 'SENT' FROM "optional_email_deliveries"
           WHERE "id" = ANY($1::uuid[])`,
          [eligibleIds],
        );
      } else {
        await client.query(
          `UPDATE "optional_email_deliveries" SET "state" = CASE WHEN "attempts" + 1 >= $2 THEN 'FAILED'::"OptionalEmailDeliveryState" ELSE 'PENDING'::"OptionalEmailDeliveryState" END,
           "attempts" = "attempts" + 1, "failedAt" = CASE WHEN "attempts" + 1 >= $2 THEN now() ELSE NULL END,
           "lastErrorClass" = 'SMTP_FAILURE', "updatedAt" = now() WHERE "id" = ANY($1::uuid[])`,
          [eligibleIds, MAX_ATTEMPTS],
        );
        await client.query(
          `INSERT INTO "optional_email_attempts" ("id", "deliveryId", "attempt", "state", "errorClass")
           SELECT gen_random_uuid(), "id", "attempts", 'FAILED', 'SMTP_FAILURE'
           FROM "optional_email_deliveries" WHERE "id" = ANY($1::uuid[])`,
          [eligibleIds],
        );
        failed = true;
      }
      await client.query("COMMIT");
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      throw new Error("Optional email processing failed");
    } finally {
      client.release();
    }
    if (failed) throw new Error("Optional email delivery failed");
  };
}
