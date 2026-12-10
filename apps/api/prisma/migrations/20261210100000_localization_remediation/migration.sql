-- CreateTable
CREATE TABLE "localization_translation_history" (
    "id" TEXT NOT NULL,
    "keyCode" TEXT NOT NULL,
    "languageCode" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT,
    "sourceVersion" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "auditRecordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "localization_translation_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "localization_translation_history_keyCode_languageCode_creat_idx"
  ON "localization_translation_history" ("keyCode", "languageCode", "createdAt");

-- History is append-only: no update and no delete, even for the owner role.
CREATE FUNCTION "localization_history_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Localization translation history is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "localization_translation_history_append_only"
  BEFORE UPDATE OR DELETE ON "localization_translation_history"
  FOR EACH ROW EXECUTE FUNCTION "localization_history_append_only"();

-- Codes in the registry are canonical; a language row is never renamed.
ALTER TABLE "localization_languages" ADD CONSTRAINT "localization_languages_code_length_check"
  CHECK (char_length("code") BETWEEN 2 AND 16);
