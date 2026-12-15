-- LOC-04F: optimistic concurrency for Localization Registry.
--
-- Row revision (monotonic, >= 1). Every change of a row increments it in the
-- same statement that checks the expected revision (compare-and-set), so a
-- stale editor can never overwrite a newer row. The backfill is the column
-- default: every existing row starts at revision 1.
--
-- Generation identity needs no new column: row ids are UUIDs that are never
-- reused, so a deleted-and-recreated key or translation gets a new id, and a
-- token that carries the old id is refused (ABA protection).
--
-- Source version and source hash keep governing translation freshness; the
-- catalog version keeps governing the published runtime snapshot. Neither is
-- replaced by the row revision.

-- AlterTable
ALTER TABLE "localization_languages" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "localization_keys" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "localization_translations" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;

-- Row invariant: revision never drops below 1.
ALTER TABLE "localization_languages" ADD CONSTRAINT "localization_languages_revision_chk" CHECK ("revision" >= 1);
ALTER TABLE "localization_keys" ADD CONSTRAINT "localization_keys_revision_chk" CHECK ("revision" >= 1);
ALTER TABLE "localization_translations" ADD CONSTRAINT "localization_translations_revision_chk" CHECK ("revision" >= 1);
