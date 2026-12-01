CREATE TABLE "research_subscription_notifications" (
    "id" UUID NOT NULL,
    "recipientId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "factId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "retractedAt" TIMESTAMP(3),
    CONSTRAINT "research_subscription_notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "research_subscription_notification_cursors" (
    "pageId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "factId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "research_subscription_notification_cursors_pkey" PRIMARY KEY ("pageId"),
    CONSTRAINT "research_subscription_notification_cursors_sequence_check" CHECK ("sequence" > 0)
);

CREATE UNIQUE INDEX "research_subscription_notifications_recipientId_factId_key" ON "research_subscription_notifications"("recipientId", "factId");
CREATE INDEX "research_subscription_notifications_recipientId_retractedAt_occurredAt_id_idx" ON "research_subscription_notifications"("recipientId", "retractedAt", "occurredAt", "id");
CREATE INDEX "research_subscription_notifications_pageId_retractedAt_idx" ON "research_subscription_notifications"("pageId", "retractedAt");

ALTER TABLE "research_subscription_notifications" ADD CONSTRAINT "research_subscription_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
