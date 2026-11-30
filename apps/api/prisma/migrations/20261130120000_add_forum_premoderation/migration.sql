-- Per-forum premoderation and the queue of posts waiting for approval.
CREATE TYPE "ForumPremoderationMode" AS ENUM ('NEWCOMERS', 'ALL');
CREATE TYPE "ForumSubmissionStatus" AS ENUM (
  'PENDING', 'PUBLISHING', 'APPROVED', 'REJECTED'
);

CREATE TABLE "forum_premoderation" (
  "forumId" TEXT NOT NULL,
  "mode" "ForumPremoderationMode" NOT NULL,
  "threshold" INTEGER NOT NULL,

  CONSTRAINT "forum_premoderation_pkey" PRIMARY KEY ("forumId")
);

CREATE TABLE "forum_submissions" (
  "id" TEXT NOT NULL,
  "forumId" TEXT NOT NULL,
  "topicId" TEXT,
  "authorId" TEXT NOT NULL,
  "status" "ForumSubmissionStatus" NOT NULL DEFAULT 'PENDING',
  "payload" JSONB NOT NULL,
  "excerpt" TEXT NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "publishedPostId" TEXT,

  CONSTRAINT "forum_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "forum_submissions_status_createdAt_idx"
  ON "forum_submissions" ("status", "createdAt");
CREATE INDEX "forum_submissions_authorId_status_idx"
  ON "forum_submissions" ("authorId", "status");

ALTER TABLE "forum_premoderation"
  ADD CONSTRAINT "forum_premoderation_forumId_fkey"
  FOREIGN KEY ("forumId") REFERENCES "forums"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_submissions"
  ADD CONSTRAINT "forum_submissions_forumId_fkey"
  FOREIGN KEY ("forumId") REFERENCES "forums"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "forum_submissions"
  ADD CONSTRAINT "forum_submissions_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
