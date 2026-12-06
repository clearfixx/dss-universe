-- Who downloaded an attached file of a forum post.
CREATE TABLE "forum_file_downloads" (
    "postId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forum_file_downloads_pkey" PRIMARY KEY ("postId","mediaId","userId")
);

CREATE INDEX "forum_file_downloads_postId_mediaId_lastAt_idx" ON "forum_file_downloads"("postId", "mediaId", "lastAt");
CREATE INDEX "forum_file_downloads_userId_idx" ON "forum_file_downloads"("userId");

ALTER TABLE "forum_file_downloads" ADD CONSTRAINT "forum_file_downloads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_file_downloads" ADD CONSTRAINT "forum_file_downloads_postId_fkey" FOREIGN KEY ("postId") REFERENCES "forum_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
