-- CreateEnum
CREATE TYPE "LocalizationKeyOrigin" AS ENUM ('SYSTEM', 'CUSTOM');

-- CreateTable
CREATE TABLE "localization_languages" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "normalizedCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localization_languages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "localization_keys" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "origin" "LocalizationKeyOrigin" NOT NULL,
    "sourceUk" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "sourceVersion" INTEGER NOT NULL DEFAULT 1,
    "context" TEXT,
    "systemSourceHash" TEXT,
    "retiredAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localization_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "localization_translations" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "languageId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "sourceVersion" INTEGER NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localization_translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "localization_catalog_state" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localization_catalog_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "localization_languages_code_key" ON "localization_languages"("code");

-- CreateIndex
CREATE UNIQUE INDEX "localization_languages_normalizedCode_key" ON "localization_languages"("normalizedCode");

-- CreateIndex
CREATE UNIQUE INDEX "localization_keys_key_key" ON "localization_keys"("key");

-- CreateIndex
CREATE INDEX "localization_keys_namespace_idx" ON "localization_keys"("namespace");

-- CreateIndex
CREATE INDEX "localization_keys_origin_retiredAt_idx" ON "localization_keys"("origin", "retiredAt");

-- CreateIndex
CREATE INDEX "localization_translations_languageId_idx" ON "localization_translations"("languageId");

-- CreateIndex
CREATE UNIQUE INDEX "localization_translations_keyId_languageId_key" ON "localization_translations"("keyId", "languageId");

-- AddForeignKey
ALTER TABLE "localization_translations" ADD CONSTRAINT "localization_translations_keyId_fkey" FOREIGN KEY ("keyId") REFERENCES "localization_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "localization_translations" ADD CONSTRAINT "localization_translations_languageId_fkey" FOREIGN KEY ("languageId") REFERENCES "localization_languages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Invariants (defense in depth: the service layer enforces the same rules).

-- Languages: canonical lower-case mirror, Ukrainian always active and primary,
-- a primary language is always active, and at most one primary language.
ALTER TABLE "localization_languages"
  ADD CONSTRAINT "localization_languages_normalized_code_check"
    CHECK ("normalizedCode" = lower("code")),
  ADD CONSTRAINT "localization_languages_primary_active_check"
    CHECK (NOT "isPrimary" OR "isActive"),
  ADD CONSTRAINT "localization_languages_uk_invariant_check"
    CHECK ("normalizedCode" <> 'uk' OR ("code" = 'uk' AND "isActive" AND "isPrimary"));

CREATE UNIQUE INDEX "localization_languages_one_primary_idx"
  ON "localization_languages" ("isPrimary") WHERE "isPrimary";

-- Ukrainian can never be deleted.
CREATE FUNCTION "localization_forbid_uk_delete"() RETURNS trigger AS $$
BEGIN
  IF OLD."normalizedCode" = 'uk' THEN
    RAISE EXCEPTION 'Ukrainian interface language cannot be deleted';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "localization_languages_uk_delete_guard"
  BEFORE DELETE ON "localization_languages"
  FOR EACH ROW EXECUTE FUNCTION "localization_forbid_uk_delete"();

-- Keys: a key is either system (has a bundled fingerprint) or custom (has none).
ALTER TABLE "localization_keys"
  ADD CONSTRAINT "localization_keys_key_length_check"
    CHECK (char_length("key") BETWEEN 1 AND 200),
  ADD CONSTRAINT "localization_keys_source_version_check"
    CHECK ("sourceVersion" >= 1),
  ADD CONSTRAINT "localization_keys_origin_fingerprint_check"
    CHECK (("origin" = 'SYSTEM') = ("systemSourceHash" IS NOT NULL));

-- System keys are never deleted; they are retired instead.
CREATE FUNCTION "localization_forbid_system_key_delete"() RETURNS trigger AS $$
BEGIN
  IF OLD."origin" = 'SYSTEM' THEN
    RAISE EXCEPTION 'System localization key cannot be deleted: %', OLD."key";
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "localization_keys_system_delete_guard"
  BEFORE DELETE ON "localization_keys"
  FOR EACH ROW EXECUTE FUNCTION "localization_forbid_system_key_delete"();

-- Translations: a stored value is never blank (blank means "missing" and the row is removed).
ALTER TABLE "localization_translations"
  ADD CONSTRAINT "localization_translations_value_check"
    CHECK (char_length(btrim("value")) > 0),
  ADD CONSTRAINT "localization_translations_source_version_check"
    CHECK ("sourceVersion" >= 1);

-- Catalog state is a singleton.
ALTER TABLE "localization_catalog_state"
  ADD CONSTRAINT "localization_catalog_state_singleton_check"
    CHECK ("id" = 1),
  ADD CONSTRAINT "localization_catalog_state_version_check"
    CHECK ("version" >= 1);

-- Initial data: only the active Ukrainian language and the catalog version row.
INSERT INTO "localization_languages"
  ("id", "code", "normalizedCode", "name", "isActive", "isPrimary", "createdAt", "updatedAt")
VALUES
  ('00000000-0000-4000-8000-000000000001', 'uk', 'uk', 'Українська', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "localization_catalog_state" ("id", "version", "updatedAt")
VALUES (1, 1, CURRENT_TIMESTAMP);
