CREATE TABLE "research_navigation_nodes" (
    "id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "parentId" TEXT,
    "categoryId" TEXT,
    "manualId" TEXT,
    "collectionId" TEXT,
    "pageId" TEXT,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "research_navigation_nodes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "research_navigation_exactly_one_target" CHECK (num_nonnulls("categoryId", "manualId", "collectionId", "pageId") = 1),
    CONSTRAINT "research_navigation_nonnegative_position" CHECK ("position" >= 0),
    CONSTRAINT "research_navigation_not_self_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id")
);

CREATE INDEX "research_navigation_nodes_language_parent_position_id_idx" ON "research_navigation_nodes"("language", "parentId", "position", "id");
CREATE INDEX "research_navigation_nodes_categoryId_idx" ON "research_navigation_nodes"("categoryId");
CREATE INDEX "research_navigation_nodes_manualId_idx" ON "research_navigation_nodes"("manualId");
CREATE INDEX "research_navigation_nodes_collectionId_idx" ON "research_navigation_nodes"("collectionId");
CREATE INDEX "research_navigation_nodes_pageId_idx" ON "research_navigation_nodes"("pageId");

ALTER TABLE "research_navigation_nodes" ADD CONSTRAINT "research_navigation_nodes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "research_navigation_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_navigation_nodes" ADD CONSTRAINT "research_navigation_nodes_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "research_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_navigation_nodes" ADD CONSTRAINT "research_navigation_nodes_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "research_manuals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_navigation_nodes" ADD CONSTRAINT "research_navigation_nodes_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "research_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "research_navigation_nodes" ADD CONSTRAINT "research_navigation_nodes_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "research_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
