CREATE TYPE "ResearchPublicationFactAction" AS ENUM ('QUALIFY', 'WITHDRAW');
CREATE TYPE "ResearchPublicationFactCause" AS ENUM ('BASELINE', 'PUBLISHED', 'REPLACED', 'ROLLED_BACK', 'ARCHIVED', 'RESTORED', 'TOMBSTONED');

CREATE TABLE "research_publication_facts" (
    "id" UUID NOT NULL,
    "pageId" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "sourceRevisionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "generation" INTEGER NOT NULL,
    "action" "ResearchPublicationFactAction" NOT NULL,
    "cause" "ResearchPublicationFactCause" NOT NULL,
    "actorId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "research_publication_facts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "research_publication_fact_positive_sequence" CHECK ("sequence" > 0),
    CONSTRAINT "research_publication_fact_nonnegative_generation" CHECK ("generation" >= 0)
);

CREATE UNIQUE INDEX "research_publication_facts_pageId_sequence_key" ON "research_publication_facts"("pageId", "sequence");
CREATE INDEX "research_publication_facts_sourceRevisionId_sequence_idx" ON "research_publication_facts"("sourceRevisionId", "sequence");
CREATE INDEX "research_publication_facts_pageId_occurredAt_id_idx" ON "research_publication_facts"("pageId", "occurredAt", "id");

ALTER TABLE "research_publication_facts" ADD CONSTRAINT "research_publication_facts_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "research_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_publication_facts" ADD CONSTRAINT "research_publication_facts_revisionId_pageId_fkey" FOREIGN KEY ("revisionId", "pageId") REFERENCES "research_revisions"("id", "pageId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_publication_facts" ADD CONSTRAINT "research_publication_facts_sourceRevisionId_pageId_fkey" FOREIGN KEY ("sourceRevisionId", "pageId") REFERENCES "research_revisions"("id", "pageId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Current publications are recovery anchors, never retroactive reward events.
WITH RECURSIVE roots AS (
  SELECT p."id" AS "pageId", p."publishedRevisionId" AS "revisionId",
         r."id" AS "candidateId", r."rollbackFromRevisionId" AS "parentId",
         p."publicationGeneration" AS "generation", p."state" AS "pageState",
         COALESCE(p."lastPublishedAt", p."createdAt") AS "occurredAt", 0 AS "depth"
  FROM "research_pages" p
  JOIN "research_revisions" r ON r."id" = p."publishedRevisionId"
  WHERE p."state" IN ('ACTIVE', 'ARCHIVED')
  UNION ALL
  SELECT roots."pageId", roots."revisionId", r."id", r."rollbackFromRevisionId",
         roots."generation", roots."pageState", roots."occurredAt", roots."depth" + 1
  FROM roots
  JOIN "research_revisions" r ON r."id" = roots."parentId" AND r."pageId" = roots."pageId"
  WHERE roots."depth" < 1000
), anchors AS (
  SELECT DISTINCT ON ("pageId") "pageId", "revisionId", "candidateId" AS "sourceRevisionId",
         "generation", "pageState", "occurredAt"
  FROM roots
  WHERE "parentId" IS NULL
  ORDER BY "pageId", "depth" DESC
)
INSERT INTO "research_publication_facts"
  ("id", "pageId", "revisionId", "sourceRevisionId", "sequence", "generation", "action", "cause", "actorId", "occurredAt")
SELECT gen_random_uuid(), a."pageId", a."revisionId", a."sourceRevisionId", 1, a."generation",
       CASE WHEN a."pageState" = 'ACTIVE' THEN 'QUALIFY'::"ResearchPublicationFactAction"
            ELSE 'WITHDRAW'::"ResearchPublicationFactAction" END,
       'BASELINE'::"ResearchPublicationFactCause", r."authorId", a."occurredAt"
FROM anchors a
JOIN "research_revisions" r ON r."id" = a."revisionId";

CREATE FUNCTION reject_research_publication_fact_mutation() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION 'Research publication facts are immutable';
END $body$;
CREATE TRIGGER research_publication_fact_immutable BEFORE UPDATE OR DELETE ON "research_publication_facts"
FOR EACH ROW EXECUTE FUNCTION reject_research_publication_fact_mutation();
