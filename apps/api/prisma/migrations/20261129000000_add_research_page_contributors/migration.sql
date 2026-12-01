CREATE TABLE "research_page_contributors" (
  "pageId" TEXT NOT NULL,
  "contributorId" TEXT NOT NULL,
  "firstRevisionId" TEXT NOT NULL,
  "latestRevisionId" TEXT NOT NULL,
  "acceptedRevisionCount" INTEGER NOT NULL DEFAULT 1,
  "firstAcceptedAt" TIMESTAMP(3) NOT NULL,
  "lastAcceptedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "research_page_contributors_pkey"
    PRIMARY KEY ("pageId", "contributorId")
);

CREATE INDEX "research_page_contributors_page_order_idx"
  ON "research_page_contributors"("pageId", "acceptedRevisionCount", "firstAcceptedAt", "contributorId");

CREATE INDEX "research_page_contributors_actor_history_idx"
  ON "research_page_contributors"("contributorId", "lastAcceptedAt", "pageId");

ALTER TABLE "research_page_contributors"
  ADD CONSTRAINT "research_page_contributors_pageId_fkey"
  FOREIGN KEY ("pageId") REFERENCES "research_pages"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "research_page_contributors"
  ADD CONSTRAINT "research_page_contributors_contributorId_fkey"
  FOREIGN KEY ("contributorId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "research_page_contributors" (
  "pageId",
  "contributorId",
  "firstRevisionId",
  "latestRevisionId",
  "acceptedRevisionCount",
  "firstAcceptedAt",
  "lastAcceptedAt"
)
SELECT
  "pageId",
  "authorId",
  (ARRAY_AGG("id" ORDER BY "createdAt" ASC, "id" ASC))[1],
  (ARRAY_AGG("id" ORDER BY "createdAt" DESC, "id" DESC))[1],
  COUNT(*)::INTEGER,
  MIN("createdAt"),
  MAX("createdAt")
FROM "research_revisions"
WHERE "state" IN ('PUBLISHED', 'SUPERSEDED')
GROUP BY "pageId", "authorId";
