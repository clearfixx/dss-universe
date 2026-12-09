/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Worker
 * 📄 File: apps/worker/src/main.ts
 *
 * 🎯 Purpose:
 * Composes background consumers and manages their process lifecycle.
 *
 * 🧠 Responsibilities:
 * • validates configuration before opening connections;
 * • wires queue processors and manages heartbeat and shutdown.
 *
 * 🏗️ Architecture:
 * Worker composition root; business rules live in processors.
 *
 * ⚠️ Important:
 * Mail failures must not expose recipients or message contents in logs.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Queue, Worker } from "bullmq";
import { validateWorkerEnvironment } from "./environment.js";
import { Redis } from "ioredis";
import { Pool } from "pg";
import pino from "pino";
import nodemailer from "nodemailer";
import { createPasswordRecoveryProcessor } from "./password-recovery.processor.js";
import { createEmailVerificationProcessor } from "./email-verification.processor.js";
import { createSecurityEmailAlertProcessor } from "./security-email-alert.processor.js";
import {
  DSS_QUEUE_NAMES,
  type DeadLetterIntegrationEventJob,
  type IntegrationEventJob,
  type MediaProcessingJob,
  type PasswordRecoveryJob,
  type EmailVerificationJob,
  type SecurityEmailAlertJob,
  type OptionalNotificationEmailJob,
} from "@dss/jobs";
import { DeadLetterService } from "./dead-letter.service.js";
import { createIntegrationEventProcessor } from "./integration-event.processor.js";
import { INTEGRATION_EVENT_CONSUMER_NAME } from "./integration-event-consumer.js";
import { PostgresProcessedEventStore } from "./processed-event.store.js";
import { openRemoteMediaAttempt } from "./s3-media-attempt.js";
import { LocalMediaFileProcessor } from "./local-media-file.processor.js";
import { createMediaProcessingProcessor } from "./media-processing.processor.js";
import { PostgresMediaProcessingStore } from "./postgres-media-processing.store.js";
import { ClamAvMediaMalwareScanner } from "./clamav-media-malware.scanner.js";
import { PostgresActivityProjector } from "./postgres-activity.projector.js";
import { PostgresResearchSubscriptionProjector } from "./postgres-research-subscription.projector.js";
import { PostgresResearchReviewProjector } from "./postgres-research-review.projector.js";
import { PostgresResearchMentionProjector } from "./postgres-research-mention.projector.js";
import { PostgresDomainNotificationProjector } from "./postgres-domain-notification.projector.js";
import { OptionalEmailEnqueuer } from "./optional-email.enqueue.js";
import { createOptionalEmailProcessor } from "./optional-email.processor.js";
import { cleanupOptionalEmailHistory } from "./optional-email-maintenance.js";

validateWorkerEnvironment(process.env);

const connection = new Redis({
  host: process.env.REDIS_HOST ?? "localhost",
  port: Number(process.env.REDIS_PORT ?? 6379),
  maxRetriesPerRequest: null,
});
const logger = pino({
  name: "dss-worker",
  level: process.env.LOG_LEVEL ?? "info",
});
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const mailConfigured = Boolean(process.env.MAIL_HOST && process.env.MAIL_FROM);
const recoveryConfigured = Boolean(
  process.env.MAIL_HOST &&
  process.env.MAIL_FROM &&
  process.env.PASSWORD_RESET_WEB_URL,
);
const verificationConfigured = Boolean(
  process.env.MAIL_HOST &&
  process.env.MAIL_FROM &&
  process.env.EMAIL_VERIFICATION_WEB_URL,
);
const mailTransport = mailConfigured
  ? nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port: Number(process.env.MAIL_PORT ?? 587),
      secure: Number(process.env.MAIL_PORT ?? 587) === 465,
      requireTLS:
        process.env.NODE_ENV === "production" &&
        Number(process.env.MAIL_PORT ?? 587) !== 465,
      auth: process.env.MAIL_USER
        ? { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD }
        : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      logger: false,
      debug: false,
    })
  : null;
const recoveryWorker =
  mailTransport && recoveryConfigured
    ? new Worker<PasswordRecoveryJob>(
        DSS_QUEUE_NAMES.PASSWORD_RECOVERY,
        createPasswordRecoveryProcessor(
          pool,
          (mail) =>
            mailTransport.sendMail({ ...mail, from: process.env.MAIL_FROM }),
          process.env.PASSWORD_RESET_WEB_URL!,
        ),
        { connection, concurrency: 1 },
      )
    : null;
const verificationWorker =
  mailTransport && verificationConfigured
    ? new Worker<EmailVerificationJob>(
        DSS_QUEUE_NAMES.EMAIL_VERIFICATION,
        createEmailVerificationProcessor(
          pool,
          (mail) =>
            mailTransport.sendMail({ ...mail, from: process.env.MAIL_FROM }),
          process.env.EMAIL_VERIFICATION_WEB_URL!,
        ),
        { connection, concurrency: 1 },
      )
    : null;
const securityAlertWorker = mailTransport
  ? new Worker<SecurityEmailAlertJob>(
      DSS_QUEUE_NAMES.SECURITY_EMAIL_ALERTS,
      createSecurityEmailAlertProcessor((mail) =>
        mailTransport.sendMail({ ...mail, from: process.env.MAIL_FROM }),
      ),
      { connection, concurrency: 2 },
    )
  : null;
const optionalEmailQueue =
  mailTransport && process.env.OPTIONAL_EMAIL_WEB_URL
    ? new Queue<OptionalNotificationEmailJob>(
        DSS_QUEUE_NAMES.OPTIONAL_NOTIFICATIONS_EMAIL,
        { connection },
      )
    : null;
const optionalEmailEnqueuer = optionalEmailQueue
  ? new OptionalEmailEnqueuer(pool, optionalEmailQueue)
  : null;
const optionalEmailWorker =
  optionalEmailQueue && mailTransport
    ? new Worker<OptionalNotificationEmailJob>(
        DSS_QUEUE_NAMES.OPTIONAL_NOTIFICATIONS_EMAIL,
        createOptionalEmailProcessor(
          pool,
          (mail) =>
            mailTransport.sendMail({ ...mail, from: process.env.MAIL_FROM }),
          process.env.OPTIONAL_EMAIL_WEB_URL!,
        ),
        { connection, concurrency: 2 },
      )
    : null;
optionalEmailWorker?.on("failed", (job) => {
  logger.error({ jobId: job?.id }, "Optional email delivery failed");
});
securityAlertWorker?.on("failed", (job) => {
  logger.error({ jobId: job?.id }, "Security email alert delivery failed");
});
verificationWorker?.on("failed", (job) => {
  logger.error({ jobId: job?.id }, "Email verification delivery failed");
});
recoveryWorker?.on("failed", (job) => {
  // SMTP errors can include recipients or message content. Keep logs secret-free.
  logger.error({ jobId: job?.id }, "Password recovery delivery failed");
});
if (!recoveryConfigured)
  logger.warn(
    "Password recovery worker disabled: configure SMTP and PASSWORD_RESET_WEB_URL",
  );
const deadLetterQueue = new Queue<DeadLetterIntegrationEventJob>(
  DSS_QUEUE_NAMES.INTEGRATION_EVENTS_DEAD_LETTER,
  { connection },
);
const deadLetters = new DeadLetterService(
  pool,
  deadLetterQueue,
  INTEGRATION_EVENT_CONSUMER_NAME,
);
const activityProjector = new PostgresActivityProjector(pool);
const researchSubscriptionProjector = new PostgresResearchSubscriptionProjector(
  pool,
);
const researchReviewProjector = new PostgresResearchReviewProjector(pool);
const researchMentionProjector = new PostgresResearchMentionProjector(pool);
const domainNotificationProjector = new PostgresDomainNotificationProjector(
  pool,
);
const worker = new Worker<IntegrationEventJob>(
  DSS_QUEUE_NAMES.INTEGRATION_EVENTS,
  createIntegrationEventProcessor(
    new PostgresProcessedEventStore(pool),
    async (event) => {
      await activityProjector.project(event);
      await researchSubscriptionProjector.project(event);
      await researchReviewProjector.project(event);
      await researchMentionProjector.project(event);
      await domainNotificationProjector.project(event);
      await optionalEmailEnqueuer?.enqueue(event);
    },
    INTEGRATION_EVENT_CONSUMER_NAME,
  ),
  { connection },
);
const mediaWorker = new Worker<MediaProcessingJob>(
  DSS_QUEUE_NAMES.MEDIA_PROCESSING,
  createMediaProcessingProcessor(
    new PostgresMediaProcessingStore(pool),
    new LocalMediaFileProcessor(),
    new ClamAvMediaMalwareScanner(),
    openRemoteMediaAttempt,
  ),
  { connection },
);
worker.on("failed", (job, error) => {
  if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
  void deadLetters.record({
    event: job.data,
    ...(job.id ? { sourceJobId: job.id } : {}),
    reason: error.message,
    attempts: job.attemptsMade,
    failedAt: new Date().toISOString(),
  });
  logger.error(
    { jobId: job.id, eventId: job.data.eventId, err: error },
    "Integration event job exhausted retries",
  );
});
worker.on("completed", (job, result) => {
  logger.info(
    { jobId: job.id, eventId: job.data.eventId, duplicate: result.duplicate },
    "Integration event processed",
  );
});
mediaWorker.on("failed", (job, error) => {
  logger.error(
    { jobId: job?.id, uploadSessionId: job?.data.uploadSessionId, err: error },
    "Media processing job failed",
  );
});
mediaWorker.on("completed", (job, result) => {
  logger.info(
    {
      jobId: job.id,
      uploadSessionId: job.data.uploadSessionId,
      quarantined: result.quarantined,
    },
    "Media upload accepted for processing",
  );
});

const heartbeat = setInterval(() => {
  void connection.set(
    "dss:worker:integration-events:heartbeat",
    new Date().toISOString(),
    "EX",
    30,
  );
}, 10_000);
heartbeat.unref();

async function runOptionalEmailMaintenance(): Promise<void> {
  await cleanupOptionalEmailHistory(pool);
  if (!optionalEmailQueue) return;
  for (;;) {
    const cleaned = await optionalEmailQueue.clean(
      30 * 24 * 60 * 60 * 1000,
      1000,
      "failed",
    );
    if (cleaned.length < 1000) return;
  }
}
const emailMaintenance = setInterval(
  () => {
    void runOptionalEmailMaintenance().catch(() => {
      logger.error("Optional email maintenance failed");
    });
  },
  24 * 60 * 60 * 1000,
);
emailMaintenance.unref();
void runOptionalEmailMaintenance().catch(() => {
  logger.error("Optional email maintenance failed");
});

async function shutdown(): Promise<void> {
  clearInterval(heartbeat);
  clearInterval(emailMaintenance);
  await worker.close();
  await mediaWorker.close();
  await recoveryWorker?.close();
  await verificationWorker?.close();
  await securityAlertWorker?.close();
  await optionalEmailWorker?.close();
  mailTransport?.close();
  await deadLetterQueue.close();
  await optionalEmailQueue?.close();
  await pool.end();
  await connection.quit();
}
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
