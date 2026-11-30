-- Reports of forum posts and their review by the section's moderators.
CREATE TYPE "ForumReportCategory" AS ENUM (
  'SPAM', 'ABUSE', 'OFFTOPIC', 'ILLEGAL', 'OTHER'
);
CREATE TYPE "ForumReportStatus" AS ENUM ('OPEN', 'UPHELD', 'DISMISSED');

CREATE TABLE "forum_post_reports" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "category" "ForumReportCategory" NOT NULL,
  "comment" TEXT,
  "status" "ForumReportStatus" NOT NULL DEFAULT 'OPEN',
  "resolvedById" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "forum_post_reports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "forum_post_reports_status_createdAt_idx"
  ON "forum_post_reports" ("status", "createdAt");
CREATE INDEX "forum_post_reports_postId_status_idx"
  ON "forum_post_reports" ("postId", "status");
-- One open report per person and post.
CREATE UNIQUE INDEX "forum_post_reports_open_unique"
  ON "forum_post_reports" ("postId", "reporterId")
  WHERE "status" = 'OPEN';

ALTER TABLE "forum_post_reports"
  ADD CONSTRAINT "forum_post_reports_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "forum_posts"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "forum_post_reports"
  ADD CONSTRAINT "forum_post_reports_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
