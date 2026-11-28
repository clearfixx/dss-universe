-- Mention inbox (owner 2026-11-28: mentions only).
CREATE TABLE "mention_notifications" (
  "id" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  "retractedAt" TIMESTAMP(3),
  CONSTRAINT "mention_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mention_notifications_recipientId_sourceType_sourceId_key"
  ON "mention_notifications"("recipientId", "sourceType", "sourceId");
CREATE INDEX "mention_notifications_recipientId_retractedAt_createdAt_idx"
  ON "mention_notifications"("recipientId", "retractedAt", "createdAt");
CREATE INDEX "mention_notifications_sourceType_sourceId_idx"
  ON "mention_notifications"("sourceType", "sourceId");

ALTER TABLE "mention_notifications"
  ADD CONSTRAINT "mention_notifications_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mention_notifications"
  ADD CONSTRAINT "mention_notifications_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
