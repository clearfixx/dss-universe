-- DropForeignKey
ALTER TABLE "AdminElevation" DROP CONSTRAINT "AdminElevation_sessionId_fkey";

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "adminElevationEpoch" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "sessions_id_userId_key" ON "sessions"("id", "userId");

-- AddForeignKey
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_sessionId_userId_fkey" FOREIGN KEY ("sessionId", "userId") REFERENCES "sessions"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row invariants (LOC-04E security remediation). Prisma cannot express CHECK
-- constraints, so they live here. The active-session uniqueness is a plain
-- UNIQUE index on the nullable "activeSessionId": PostgreSQL allows many NULLs,
-- so only active rows (non-NULL) are unique.

-- activeSessionId, when set, equals the elevation's session.
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_active_session_match_chk"
  CHECK ("activeSessionId" IS NULL OR "activeSessionId" = "sessionId");

-- An active elevation has no end marker.
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_active_not_ended_chk"
  CHECK ("activeSessionId" IS NULL OR ("endedAt" IS NULL AND "endReason" IS NULL));

-- An ended elevation is released and carries a reason.
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_ended_released_chk"
  CHECK ("endedAt" IS NULL OR ("activeSessionId" IS NULL AND "endReason" IS NOT NULL));

-- Timestamps are consistent: elevated <= lastActivity <= idle <= absolute.
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_timestamps_chk"
  CHECK ("elevatedAt" <= "lastActivityAt"
    AND "lastActivityAt" <= "idleExpiresAt"
    AND "idleExpiresAt" <= "absoluteExpiresAt"
    AND "elevatedAt" < "absoluteExpiresAt");
