"use server";

import { callLocalizationAdmin } from "./localization-center-transport";
import {
  CREATE_KEY_MUTATION,
  DELETION_PREVIEW_QUERY,
  CREATE_LANGUAGE_MUTATION,
  DELETE_KEY_MUTATION,
  REMOVE_TRANSLATION_MUTATION,
  RENAME_LANGUAGE_MUTATION,
  SAVE_TRANSLATION_MUTATION,
  SET_LANGUAGE_ACTIVE_MUTATION,
  UPDATE_KEY_CONTEXT_MUTATION,
  UPDATE_KEY_SOURCE_MUTATION,
} from "./localization-center-operations";
import {
  type DeletionPreviewView,
  type KeyView,
  type LanguageView,
  type LocalizationOutcome,
  type TranslationView,
} from "./localization-center-model";

/**
 * Administrative writes of the Localization Center (LOC-04G G2). Each action
 * receives the concurrency tokens the editor actually saw and forwards them
 * unchanged. Nothing here re-reads a newer token to hide a conflict; the API
 * decides, and a conflict comes back typed.
 *
 * Client-side checks are only a convenience. The API validates everything.
 */

const VALIDATION_FAILED: LocalizationOutcome<never> = {
  ok: false,
  failure: { kind: "validation" },
};

function text(value: unknown, max: number, { allowEmpty = false } = {}): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) return null;
  if (trimmed.length > max) return null;
  return trimmed;
}

function version(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1
    ? value
    : null;
}

function token(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= 64
    ? value
    : null;
}

export type CreateLanguageInput = { code: string; name: string };

export async function createLocalizationLanguageAction(
  input: CreateLanguageInput,
): Promise<LocalizationOutcome<LanguageView>> {
  const code = text(input?.code, 16);
  const name = text(input?.name, 80);
  if (!code || !name) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    createLocalizationLanguage: LanguageView;
  }>(CREATE_LANGUAGE_MUTATION, { input: { code, name } });
  if (!result.ok) return result;
  return { ok: true, data: result.data.createLocalizationLanguage };
}

export type LanguageTokenInput = { code: string; expectedGenerationId: string; expectedVersion: number };

export async function renameLocalizationLanguageAction(
  input: LanguageTokenInput & { name: string },
): Promise<LocalizationOutcome<LanguageView>> {
  const code = text(input?.code, 16);
  const name = text(input?.name, 80);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  if (!code || !name || !generationId || !expectedVersion) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    updateLocalizationLanguageName: LanguageView;
  }>(RENAME_LANGUAGE_MUTATION, {
    code,
    name,
    expectedGenerationId: generationId,
    expectedVersion,
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.updateLocalizationLanguageName };
}

export async function setLocalizationLanguageActiveAction(
  input: LanguageTokenInput & { active: boolean },
): Promise<LocalizationOutcome<LanguageView>> {
  const code = text(input?.code, 16);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  if (!code || !generationId || !expectedVersion || typeof input?.active !== "boolean") {
    return VALIDATION_FAILED;
  }
  const result = await callLocalizationAdmin<{
    setLocalizationLanguageActive: LanguageView;
  }>(SET_LANGUAGE_ACTIVE_MUTATION, {
    code,
    active: input.active,
    expectedGenerationId: generationId,
    expectedVersion,
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.setLocalizationLanguageActive };
}

export type CreateKeyInput = { key: string; sourceUk: string; context?: string | null };

export async function createLocalizationKeyAction(
  input: CreateKeyInput,
): Promise<LocalizationOutcome<KeyView>> {
  const key = text(input?.key, 200);
  const sourceUk = text(input?.sourceUk, 2000);
  const context = input?.context == null ? null : text(input.context, 500, { allowEmpty: true });
  if (!key || !sourceUk) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{ createLocalizationKey: KeyView }>(
    CREATE_KEY_MUTATION,
    { input: { key, sourceUk, ...(context ? { context } : {}) } },
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.createLocalizationKey };
}

export type KeyTokenInput = { key: string; expectedGenerationId: string; expectedVersion: number };

export async function updateLocalizationKeySourceAction(
  input: KeyTokenInput & { sourceUk: string },
): Promise<LocalizationOutcome<KeyView>> {
  const key = text(input?.key, 200);
  const sourceUk = text(input?.sourceUk, 2000);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  if (!key || !sourceUk || !generationId || !expectedVersion) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    updateLocalizationKeySource: KeyView;
  }>(UPDATE_KEY_SOURCE_MUTATION, {
    key,
    sourceUk,
    expectedGenerationId: generationId,
    expectedVersion,
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.updateLocalizationKeySource };
}

export async function updateLocalizationKeyContextAction(
  input: KeyTokenInput & { context: string | null },
): Promise<LocalizationOutcome<KeyView>> {
  const key = text(input?.key, 200);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  const context = input?.context == null ? null : text(input.context, 500, { allowEmpty: true });
  if (!key || !generationId || !expectedVersion) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    updateLocalizationKeyContext: KeyView;
  }>(UPDATE_KEY_CONTEXT_MUTATION, {
    key,
    context,
    expectedGenerationId: generationId,
    expectedVersion,
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.updateLocalizationKeyContext };
}

export async function deleteLocalizationKeyAction(
  input: KeyTokenInput,
): Promise<LocalizationOutcome<{ translationsRemoved: number }>> {
  const key = text(input?.key, 200);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  if (!key || !generationId || !expectedVersion) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    deleteLocalizationKey: { translationsRemoved: number };
  }>(DELETE_KEY_MUTATION, {
    key,
    expectedGenerationId: generationId,
    expectedVersion,
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.deleteLocalizationKey };
}

/**
 * Save a translation with the snapshot the editor saw. For an existing
 * translation, expectedGenerationId and expectedVersion are required together;
 * for a new one, both are omitted. expectedSourceVersion always applies.
 */
export type SaveTranslationInput = {
  key: string;
  locale: string;
  value: string;
  expectedKeyGenerationId: string;
  expectedSourceVersion: number;
  expectedGenerationId?: string | null;
  expectedVersion?: number | null;
};

export async function saveLocalizationTranslationAction(
  input: SaveTranslationInput,
): Promise<LocalizationOutcome<TranslationView>> {
  const key = text(input?.key, 200);
  const locale = text(input?.locale, 16);
  const value = text(input?.value, 4000, { allowEmpty: true });
  const keyGeneration = token(input?.expectedKeyGenerationId);
  const sourceVersion = version(input?.expectedSourceVersion);
  if (!key || !locale || value === null || !keyGeneration || !sourceVersion) {
    return VALIDATION_FAILED;
  }
  const existingGeneration = input.expectedGenerationId == null ? null : token(input.expectedGenerationId);
  const existingVersion = input.expectedVersion == null ? null : version(input.expectedVersion);
  // An existing translation carries both tokens or neither: never half a precondition.
  if ((existingGeneration === null) !== (existingVersion === null)) return VALIDATION_FAILED;

  const result = await callLocalizationAdmin<{
    saveLocalizationTranslation: TranslationView;
  }>(SAVE_TRANSLATION_MUTATION, {
    input: {
      key,
      locale,
      value,
      expectedKeyGenerationId: keyGeneration,
      expectedSourceVersion: sourceVersion,
      ...(existingGeneration && existingVersion
        ? { expectedGenerationId: existingGeneration, expectedVersion: existingVersion }
        : {}),
    },
  });
  if (!result.ok) return result;
  return { ok: true, data: result.data.saveLocalizationTranslation };
}

export async function removeLocalizationTranslationAction(
  input: KeyTokenInput & { locale: string },
): Promise<LocalizationOutcome<boolean>> {
  const key = text(input?.key, 200);
  const locale = text(input?.locale, 16);
  const generationId = token(input?.expectedGenerationId);
  const expectedVersion = version(input?.expectedVersion);
  if (!key || !locale || !generationId || !expectedVersion) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{ removeLocalizationTranslation: boolean }>(
    REMOVE_TRANSLATION_MUTATION,
    { key, locale, expectedGenerationId: generationId, expectedVersion },
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.removeLocalizationTranslation };
}

/** Read-only preview of a language deletion. The UI offers no physical delete. */
export async function loadLanguageDeletionPreviewAction(
  code: string,
): Promise<LocalizationOutcome<DeletionPreviewView>> {
  const normalized = text(code, 16);
  if (!normalized) return VALIDATION_FAILED;
  const result = await callLocalizationAdmin<{
    adminLocalizationLanguageDeletionPreview: DeletionPreviewView;
  }>(DELETION_PREVIEW_QUERY, { code: normalized });
  if (!result.ok) return result;
  return { ok: true, data: result.data.adminLocalizationLanguageDeletionPreview };
}
