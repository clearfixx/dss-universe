-- Database invariants for the localization registry (LOC-02 finalization part II).
-- Key identity is immutable: a key name and its origin never change after creation.
CREATE OR REPLACE FUNCTION localization_keys_identity_guard() RETURNS trigger AS $$
BEGIN
  IF NEW.key IS DISTINCT FROM OLD.key THEN
    RAISE EXCEPTION 'Localization key names are immutable' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.origin IS DISTINCT FROM OLD.origin THEN
    RAISE EXCEPTION 'Localization key origin is immutable' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER localization_keys_identity_guard
  BEFORE UPDATE OF key, origin ON localization_keys
  FOR EACH ROW EXECUTE FUNCTION localization_keys_identity_guard();

-- Ukrainian is the source language: its code and name are fixed.
CREATE OR REPLACE FUNCTION localization_languages_uk_identity_guard() RETURNS trigger AS $$
BEGIN
  IF OLD."normalizedCode" = 'uk'
     AND (NEW.code IS DISTINCT FROM OLD.code OR NEW.name IS DISTINCT FROM OLD.name) THEN
    RAISE EXCEPTION 'Ukrainian is the source language and cannot be renamed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER localization_languages_uk_identity_guard
  BEFORE UPDATE ON localization_languages
  FOR EACH ROW EXECUTE FUNCTION localization_languages_uk_identity_guard();

-- The catalog state is a singleton; removing it would reset the version sequence.
CREATE OR REPLACE FUNCTION localization_catalog_state_no_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Localization catalog state is a singleton and cannot be deleted' USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER localization_catalog_state_no_delete
  BEFORE DELETE ON localization_catalog_state
  FOR EACH ROW EXECUTE FUNCTION localization_catalog_state_no_delete();

-- Source messages are non-blank and bounded, matching the shared validator.
ALTER TABLE localization_keys
  ADD CONSTRAINT localization_keys_source_check
  CHECK (length(btrim("sourceUk")) > 0 AND char_length("sourceUk") <= 2000);
