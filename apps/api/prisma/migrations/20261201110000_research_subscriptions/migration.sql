CREATE TYPE "ResearchSubscriptionTargetType" AS ENUM ('PAGE', 'CATEGORY', 'MANUAL', 'COLLECTION', 'TECHNOLOGY', 'AUTHOR');

CREATE TABLE "research_subscriptions" (
    "id" UUID NOT NULL,
    "subscriberId" TEXT NOT NULL,
    "targetType" "ResearchSubscriptionTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "research_subscriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "research_subscriptions_target_id_check" CHECK (length(trim("targetId")) > 0)
);

CREATE UNIQUE INDEX "research_subscriptions_subscriberId_targetType_targetId_key" ON "research_subscriptions"("subscriberId", "targetType", "targetId");
CREATE INDEX "research_subscriptions_targetType_targetId_createdAt_id_idx" ON "research_subscriptions"("targetType", "targetId", "createdAt", "id");
CREATE INDEX "research_subscriptions_subscriberId_createdAt_id_idx" ON "research_subscriptions"("subscriberId", "createdAt", "id");

ALTER TABLE "research_subscriptions" ADD CONSTRAINT "research_subscriptions_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
