-- Preserve the configured weight, daily limit and enabled state while
-- replacing the never-emitted Knowledge Forge placeholder with a canonical fact.
UPDATE "community_point_rules"
SET "eventName" = 'research-lab.publication.qualify.v1',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'knowledge.article.published'
  AND "eventName" = 'knowledge.article.published.v1';
