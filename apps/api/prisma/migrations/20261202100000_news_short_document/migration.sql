-- Rich short text of a News article: the canonical NEWS document, when the
-- author used the short-text editor. shortText stays the plain-text summary.
ALTER TABLE "news_articles" ADD COLUMN "shortDocument" JSONB;
