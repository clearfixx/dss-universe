CREATE TABLE "domain_notifications" (
    "id" UUID NOT NULL,
    "recipientId" TEXT NOT NULL,
    "eventId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "actorId" TEXT,
    "commentId" TEXT,
    "interactionTargetId" TEXT,
    "newsArticleId" TEXT,
    "sourceActivatedAt" TIMESTAMP(3),
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "retractedAt" TIMESTAMP(3),
    CONSTRAINT "domain_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "domain_notifications_recipient_event_kind_key" ON "domain_notifications"("recipientId", "eventId", "kind");
CREATE INDEX "domain_notifications_recipient_window_idx" ON "domain_notifications"("recipientId", "retractedAt", "occurredAt", "id");
CREATE INDEX "domain_notifications_source_idx" ON "domain_notifications"("kind", "sourceType", "sourceId", "retractedAt");

ALTER TABLE "domain_notifications" ADD CONSTRAINT "domain_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
