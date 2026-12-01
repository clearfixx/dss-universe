-- Why a topic was trashed, what was erased, and how long the trash keeps it.
CREATE TYPE "ForumRemovalReason" AS ENUM (
  'RULES', 'SPAM', 'FORBIDDEN', 'ADVERTISING', 'PERSONAL_DATA', 'OTHER'
);

ALTER TABLE "forum_topics"
  ADD COLUMN "trashReason" "ForumRemovalReason",
  ADD COLUMN "trashComment" TEXT,
  ADD COLUMN "purgedAt" TIMESTAMP(3),
  ADD COLUMN "purgedById" TEXT,
  ADD COLUMN "purgeReason" TEXT,
  ADD CONSTRAINT "forum_topics_purged_stays_trashed"
    CHECK ("purgedAt" IS NULL OR "state" = 'TRASHED');

CREATE TABLE "forum_trash_settings" (
  "id" TEXT NOT NULL,
  "retentionDays" INTEGER NOT NULL,
  "enabledAt" TIMESTAMP(3),
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "forum_trash_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "forum_trash_settings_retention_check"
    CHECK ("retentionDays" BETWEEN 0 AND 365),
  CONSTRAINT "forum_trash_settings_enabled_check"
    CHECK (("retentionDays" = 0) = ("enabledAt" IS NULL))
);
