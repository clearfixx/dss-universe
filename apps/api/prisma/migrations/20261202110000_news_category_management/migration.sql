-- News category management (Command Deck): access groups, banner, SEO,
-- search switch. Existing switches (isActive, allowComments, allowRating,
-- allowIndexing) keep their meaning and defaults.

-- CreateEnum
CREATE TYPE "NewsCategoryAccessMode" AS ENUM ('PUBLIC', 'RESTRICTED');

-- AlterTable
ALTER TABLE "news_categories"
  ADD COLUMN "bannerMediaId" TEXT,
  ADD COLUMN "accessMode" "NewsCategoryAccessMode" NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN "searchable" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "seoTitle" TEXT,
  ADD COLUMN "seoDescription" TEXT,
  ADD COLUMN "seoKeywords" TEXT,
  ADD COLUMN "ogTitle" TEXT,
  ADD COLUMN "ogDescription" TEXT,
  ADD COLUMN "ogImageMediaId" TEXT;

-- CreateTable
CREATE TABLE "news_category_audience" (
    "categoryId" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,

    CONSTRAINT "news_category_audience_pkey" PRIMARY KEY ("categoryId","subjectKey")
);

-- CreateIndex
CREATE INDEX "news_category_audience_subjectKey_categoryId_idx" ON "news_category_audience"("subjectKey", "categoryId");

-- AddForeignKey
ALTER TABLE "news_category_audience" ADD CONSTRAINT "news_category_audience_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "news_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same key grammar as Community Hub audiences (role:<name> or group:<key>).
ALTER TABLE "news_category_audience"
  ADD CONSTRAINT "news_category_audience_key_grammar"
    CHECK ("subjectKey" ~ '^(role|group):[a-z][a-z0-9_-]{0,63}$');
