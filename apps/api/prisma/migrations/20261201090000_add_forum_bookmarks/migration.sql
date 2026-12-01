CREATE TABLE "forum_post_bookmarks" (
  "userId" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "forum_post_bookmarks_pkey" PRIMARY KEY ("userId", "postId")
);

CREATE INDEX "forum_post_bookmarks_userId_createdAt_idx"
  ON "forum_post_bookmarks"("userId", "createdAt");
CREATE INDEX "forum_post_bookmarks_postId_idx"
  ON "forum_post_bookmarks"("postId");

ALTER TABLE "forum_post_bookmarks"
  ADD CONSTRAINT "forum_post_bookmarks_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_post_bookmarks"
  ADD CONSTRAINT "forum_post_bookmarks_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "forum_posts"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
