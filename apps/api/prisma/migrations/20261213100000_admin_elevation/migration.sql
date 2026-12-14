-- CreateEnum
CREATE TYPE "AdminElevationEndReason" AS ENUM ('MANUAL_LOCK', 'IDLE_TIMEOUT', 'ABSOLUTE_TIMEOUT', 'SESSION_REVOKED', 'AUTHORITY_CHANGED', 'REPLACED');

-- CreateTable
CREATE TABLE "AdminElevation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "activeSessionId" TEXT,
    "authVersion" INTEGER NOT NULL,
    "elevatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL,
    "idleExpiresAt" TIMESTAMP(3) NOT NULL,
    "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "endReason" "AdminElevationEndReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminElevation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminElevation_activeSessionId_key" ON "AdminElevation"("activeSessionId");

-- CreateIndex
CREATE INDEX "AdminElevation_userId_elevatedAt_idx" ON "AdminElevation"("userId", "elevatedAt");

-- CreateIndex
CREATE INDEX "AdminElevation_sessionId_idx" ON "AdminElevation"("sessionId");

-- AddForeignKey
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminElevation" ADD CONSTRAINT "AdminElevation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

