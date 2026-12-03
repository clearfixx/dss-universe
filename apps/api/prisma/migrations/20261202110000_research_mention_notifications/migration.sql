CREATE TABLE "research_mention_notifications" (
    "id" UUID NOT NULL,
    "recipientId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "factId" TEXT NOT NULL,
    "sourceRevisionId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    CONSTRAINT "research_mention_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "research_mention_notifications_recipientId_factId_key" ON "research_mention_notifications"("recipientId", "factId");
CREATE INDEX "research_mention_notifications_recipient_window_idx" ON "research_mention_notifications"("recipientId", "occurredAt", "id");

ALTER TABLE "research_mention_notifications" ADD CONSTRAINT "research_mention_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
