CREATE TYPE "OptionalEmailDeliveryState" AS ENUM ('PENDING', 'SENT', 'SKIPPED', 'FAILED');

ALTER TABLE "user_notification_preferences"
  ADD COLUMN "emailLocale" TEXT NOT NULL DEFAULT 'uk';

CREATE TABLE "optional_email_deliveries" (
  "id" UUID NOT NULL,
  "recipientId" TEXT NOT NULL,
  "eventId" UUID NOT NULL,
  "notificationId" UUID NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "templateKey" TEXT NOT NULL,
  "templateVersion" INTEGER NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'uk',
  "state" "OptionalEmailDeliveryState" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastErrorClass" TEXT,
  "dueAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveredAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "optional_email_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "optional_email_delivery_attempts_check" CHECK ("attempts" >= 0),
  CONSTRAINT "optional_email_delivery_template_version_check" CHECK ("templateVersion" > 0)
);

CREATE UNIQUE INDEX "optional_email_delivery_fact_key"
  ON "optional_email_deliveries"("recipientId", "eventId", "notificationId");
CREATE INDEX "optional_email_delivery_due_idx"
  ON "optional_email_deliveries"("state", "dueAt", "id");
CREATE INDEX "optional_email_delivery_failure_retention_idx"
  ON "optional_email_deliveries"("state", "failedAt");
ALTER TABLE "optional_email_deliveries" ADD CONSTRAINT "optional_email_deliveries_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "optional_email_attempts" (
  "id" UUID NOT NULL,
  "deliveryId" UUID NOT NULL,
  "attempt" INTEGER NOT NULL,
  "state" "OptionalEmailDeliveryState" NOT NULL,
  "errorClass" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "optional_email_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "optional_email_attempt_number_check" CHECK ("attempt" > 0)
);

CREATE UNIQUE INDEX "optional_email_attempt_number_key"
  ON "optional_email_attempts"("deliveryId", "attempt");
CREATE INDEX "optional_email_attempt_retention_idx"
  ON "optional_email_attempts"("createdAt", "id");
CREATE TABLE "optional_email_maintenance_runs" (
  "id" UUID NOT NULL,
  "deletedAttempts" INTEGER NOT NULL DEFAULT 0,
  "deletedDeliveries" INTEGER NOT NULL DEFAULT 0,
  "failureClass" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "optional_email_maintenance_runs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "optional_email_maintenance_started_idx"
  ON "optional_email_maintenance_runs"("startedAt", "id");
