-- «Подякувати» on forum posts.
CREATE TABLE "forum_post_thanks" (
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forum_post_thanks_pkey" PRIMARY KEY ("postId","userId")
);

CREATE INDEX "forum_post_thanks_userId_idx" ON "forum_post_thanks"("userId");

ALTER TABLE "forum_post_thanks" ADD CONSTRAINT "forum_post_thanks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_post_thanks" ADD CONSTRAINT "forum_post_thanks_postId_fkey" FOREIGN KEY ("postId") REFERENCES "forum_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
