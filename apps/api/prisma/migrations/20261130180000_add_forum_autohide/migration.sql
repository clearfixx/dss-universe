ALTER TABLE "forum_posts" ADD COLUMN "autoHiddenAt" TIMESTAMP(3);

CREATE TABLE "forum_report_settings" (
  "id" TEXT NOT NULL,
  "autoHideThreshold" INTEGER NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "forum_report_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "forum_report_settings_threshold"
    CHECK ("autoHideThreshold" BETWEEN 0 AND 50)
);
