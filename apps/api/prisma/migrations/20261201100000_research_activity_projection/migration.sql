CREATE TABLE "activity_research_page_cursors" (
    "pageId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "activity_research_page_cursors_pkey" PRIMARY KEY ("pageId"),
    CONSTRAINT "activity_research_page_cursor_positive_sequence" CHECK ("sequence" > 0)
);
