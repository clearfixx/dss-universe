/**
 * GraphQL documents for the Localization Center (LOC-04G G2). Field and input
 * names come from the API schema; no document is invented for the client.
 */

export const CSRF_QUERY = `query LocalizationCenterCsrf { adminCsrfToken { token } }`;

const LANGUAGE_FIELDS = `id generationId code name isActive isPrimary version updatedAt
  coverage { totalKeys fresh stale missing }`;

const TRANSLATION_FIELDS = `generationId version locale value status invalid
  sourceVersion updatedAt updatedById`;

const KEY_FIELDS = `id generationId key namespace origin sourceUk sourceVersion
  context version updatedAt retiredAt selectedStatus
  translations { ${TRANSLATION_FIELDS} }`;

export const LANGUAGES_QUERY = `query LocalizationCenterLanguages {
  adminLocalizationLanguages { ${LANGUAGE_FIELDS} }
}`;

export const KEYS_QUERY = `query LocalizationCenterKeys($filter: KeyFilterInput) {
  adminLocalizationKeys(filter: $filter) {
    page pageSize total items { ${KEY_FIELDS} }
  }
}`;

export const DELETION_PREVIEW_QUERY = `query LocalizationCenterDeletionPreview($code: String!) {
  adminLocalizationLanguageDeletionPreview(code: $code) {
    code name isActive isPrimary translationCount canDelete blockers
    dependencies { category model count }
  }
}`;

export const HISTORY_QUERY = `query LocalizationCenterHistory($key: String!, $locale: String!) {
  localizationTranslationHistory(key: $key, locale: $locale) {
    id keyCode languageCode action actorId createdAt previousValue newValue
    sourceVersion auditRecordId
  }
}`;

export const CREATE_LANGUAGE_MUTATION = `mutation LocalizationCenterCreateLanguage($input: CreateLanguageInput!) {
  createLocalizationLanguage(input: $input) { ${LANGUAGE_FIELDS} }
}`;

export const RENAME_LANGUAGE_MUTATION = `mutation LocalizationCenterRenameLanguage(
  $code: String!, $name: String!, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  updateLocalizationLanguageName(
    code: $code, name: $name,
    expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  ) { ${LANGUAGE_FIELDS} }
}`;

export const SET_LANGUAGE_ACTIVE_MUTATION = `mutation LocalizationCenterSetLanguageActive(
  $code: String!, $active: Boolean!, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  setLocalizationLanguageActive(
    code: $code, active: $active,
    expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  ) { ${LANGUAGE_FIELDS} }
}`;

export const CREATE_KEY_MUTATION = `mutation LocalizationCenterCreateKey($input: CreateKeyInput!) {
  createLocalizationKey(input: $input) { ${KEY_FIELDS} }
}`;

export const UPDATE_KEY_SOURCE_MUTATION = `mutation LocalizationCenterUpdateKeySource(
  $key: String!, $sourceUk: String!, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  updateLocalizationKeySource(
    key: $key, sourceUk: $sourceUk,
    expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  ) { ${KEY_FIELDS} }
}`;

export const UPDATE_KEY_CONTEXT_MUTATION = `mutation LocalizationCenterUpdateKeyContext(
  $key: String!, $context: String, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  updateLocalizationKeyContext(
    key: $key, context: $context,
    expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  ) { ${KEY_FIELDS} }
}`;

export const DELETE_KEY_MUTATION = `mutation LocalizationCenterDeleteKey(
  $key: String!, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  deleteLocalizationKey(
    key: $key, expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  ) { translationsRemoved }
}`;

export const SAVE_TRANSLATION_MUTATION = `mutation LocalizationCenterSaveTranslation($input: SaveTranslationInput!) {
  saveLocalizationTranslation(input: $input) { ${TRANSLATION_FIELDS} }
}`;

export const REMOVE_TRANSLATION_MUTATION = `mutation LocalizationCenterRemoveTranslation(
  $key: String!, $locale: String!, $expectedGenerationId: ID!, $expectedVersion: Int!
) {
  removeLocalizationTranslation(
    key: $key, locale: $locale,
    expectedGenerationId: $expectedGenerationId, expectedVersion: $expectedVersion
  )
}`;

export const OVERVIEW_QUERY = `query LocalizationCenterOverview {
  adminLocalizationOverview {
    languageTotal activeLanguageTotal liveKeyTotal retiredKeyTotal systemKeyTotal customKeyTotal
  }
}`;

export const HISTORY_PAGE_QUERY = `query LocalizationCenterHistoryPage($filter: HistoryFilterInput) {
  adminLocalizationHistory(filter: $filter) {
    total page pageSize
    items {
      id keyCode languageCode action actorId createdAt previousValue newValue
      sourceVersion auditRecordId
    }
  }
}`;
