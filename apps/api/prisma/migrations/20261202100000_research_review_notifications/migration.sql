CREATE TABLE "research_review_notifications" (
    "id" UUID NOT NULL,
    "recipientId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "decisionEventId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    CONSTRAINT "research_review_notifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "research_review_notifications_kind_check" CHECK ("kind" IN ('PUBLISHED', 'CHANGES_REQUESTED', 'REJECTED'))
);

CREATE UNIQUE INDEX "research_review_notifications_recipientId_decisionEventId_key" ON "research_review_notifications"("recipientId", "decisionEventId");
CREATE INDEX "research_review_notifications_recipient_window_idx" ON "research_review_notifications"("recipientId", "occurredAt", "id");

ALTER TABLE "research_review_notifications" ADD CONSTRAINT "research_review_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
