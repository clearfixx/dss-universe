# Localization registry API (LOC-02)

Status: finalization part II for PR #379 is implemented on
`feat/localization-registry-api`. Not merged. Not wired to the web app. Requires
owner review. Traceability: [LOCALIZATION_LOC02_TRACEABILITY.md](LOCALIZATION_LOC02_TRACEABILITY.md).

## Sources

- Owner spec: [LOCALIZATION_COMMAND_DECK_SPEC.md](LOCALIZATION_COMMAND_DECK_SPEC.md)
- Catalog contract: [LOCALIZATION_WEB_CATALOG_FOUNDATION.md](LOCALIZATION_WEB_CATALOG_FOUNDATION.md)
- Owner decisions: [COMMAND_DECK_OWNER_DECISIONS.md](COMMAND_DECK_OWNER_DECISIONS.md)

## Components

- `packages/localization` (`@dss/localization`): ICU validation, message keys,
  locale codes, catalog merge, bundled Ukrainian system messages. Built as one
  CommonJS bundle (the ICU parser is ESM-only).
- Data model: `localization_languages`, `localization_keys`,
  `localization_translations`, `localization_catalog_state`,
  `localization_translation_history`.
- Services in `infrastructure/`:
  - `LocalizationRegistryService`: administrative operations.
  - `LocalizationCatalogService`: public read.
  - `system-key-sync.ts`: trusted system key synchronization, and the shared
    key-registry lock.

## Administrative session boundary

- Every administrative operation first calls `AdminSessionBoundary.require`.
- Production binds `UnavailableAdminSessionBoundary`, which denies every call.
  There is no environment flag.
- Tests override the provider with `test/support/allowing-admin-session.ts`.
  That class checks permissions only and must never be imported from `src/`.
- Denied sensitive calls are written to the audit log with result `DENIED`.
- The Command Deck session module is a separate system package and is not part
  of this change.

## Languages

- Languages are created disabled. Translations can be written, read and removed
  for disabled languages.
- Disabled languages are never published; the public catalog and the active
  locales list exclude them.
- Only `uk` can be activated in this release (LOC-09, LOC-10 blockers).
  Ukrainian cannot be deactivated, renamed or deleted (database and service).
- Language codes are canonical (`Intl.getCanonicalLocales`); `en-US` and `en-us`
  resolve to the same record. The code is immutable.
- Coverage per language: total keys, fresh, stale, missing. Freshness follows
  the rule below.
- Deletion preview is read-only: canonical code, name, translation count,
  dependencies per category (News, Research, user preferences), `canDelete: false`
  and the blocker list.

## Blocker: language deletion (not exposed)

No API deletes a language.

- Dependency counts run case-insensitively over `NewsArticle`, `NewsRevision`,
  `ResearchPage`, `ResearchManual`, `ResearchCollection`,
  `ResearchNavigationNode`, `ResearchSlugAlias`,
  `UserNotificationPreferences.emailLocale` and `OptionalEmailDelivery.locale`.
- A check and a delete in one transaction cannot close the race. Content created
  in another module after the check is not locked by the delete.
- Full protection needs foreign keys from the content tables to
  `localization_languages`. That changes News and Research contracts. Owner
  decision; no foreign key is added in this change.

## Keys, translations and freshness

- A translation is **fresh** only when it was written against the current
  source revision: `sourceHash` and `sourceVersion` both match the key
  (`isTranslationFresh`). Comparing the fingerprint alone is not enough: an
  A -> B -> A edit returns the fingerprint to A while the revision has moved on.
- The same rule drives the public catalog, the key view, and language coverage.
- Admin key listing: search over key, Ukrainian source and translation values;
  filters for namespace, origin (SYSTEM/CUSTOM), locale and status
  (FRESH/STALE/MISSING for that locale); pagination (max 100).
- Each key returns every translation with status, `invalid` (ICU check against
  the current source), source version, update time and actor.
- Custom keys: create, edit source (bumps the source version), delete with
  translations (history records `KEY_REMOVED`). Context is editable for any key.
- System keys: source is read-only in the API; only context is editable;
  deletion is refused (retired by synchronization).
- Source messages: non-blank, at most 2000 characters, valid ICU without markup.
  Enforced by the shared validator, the service and the database check
  `localization_keys_source_check`.
- Translations are validated with ICU against the current source before saving.

## Namespace collisions

- Message keys are nested in the catalog, so `a.b` and `a.b.c` cannot coexist.
  Creating a custom key is refused (`CONFLICT`) when any existing key, including
  a retired one, is a dotted prefix of it or it is a dotted prefix of one.
- System sync refuses a bundle that collides with itself (`INVALID_INPUT`) or
  with an existing key (`CONFLICT`).
- Creation and sync take the same transaction-scoped advisory lock
  (`localization.key-registry`), so two writers cannot both pass the check.

## Database invariants

Migration `20261211100000_localization_invariants`:

- A key's name and origin are immutable (`localization_keys_identity_guard`).
- Ukrainian's code and name are immutable (`localization_languages_uk_identity_guard`).
- The catalog state singleton cannot be deleted (`localization_catalog_state_no_delete`).
- Source text is non-blank and at most 2000 characters (`localization_keys_source_check`).

Earlier migration `20261210100000_localization_remediation`:

- Translation history is append-only (UPDATE and DELETE are rejected).
- Language codes are 2 to 16 characters.

## Translation history

- `localization_translation_history` is append-only at the database level.
- Each save or removal records the previous and new value, the source version,
  the actor and the related audit record id.
- Values live only in this table. Audit metadata keeps keys, language codes and
  source versions.
- Reading history requires `localization.history.read`, held by the owner only by
  default.

## System key bootstrap and synchronization

- Runs from the database seed (`prisma/seed/localization-keys.seed.ts`), the
  repository's trusted bootstrap path. Runs on a fresh install and on each
  release that runs `prisma db seed`.
- No HTTP endpoint, no user session, no request.
- Idempotent: an unchanged bundle changes nothing and does not bump the catalog
  version (verified by a repeated seed run).
- Serialized by the shared key-registry advisory lock.
- Never deletes keys or translations. Removed system keys are retired; restored
  keys come back.
- Editorial Ukrainian values for system keys are stored as translations and
  survive synchronization; a changed bundled source makes them stale.

## Catalog consistency

- `publishedCatalog` reads the language, catalog version and messages in one
  REPEATABLE READ transaction, so the version matches the messages returned.
- For `uk`, the catalog contains every live SYSTEM and CUSTOM key: a fresh valid override, otherwise
  the valid `sourceUk`. Retired and deleted keys are omitted. Other locales contain only fresh valid
  translations. The response shape is `{ locale, version, messages }` without admin metadata.
  Full rules: [LOCALIZATION_CATALOG_CONTRACT.md](LOCALIZATION_CATALOG_CONTRACT.md).
- Every change to the effective `uk` catalog bumps the version. Reads do not. No uk translation rows
  are created automatically.

## Verification

- `@dss/localization`: 81 unit tests, including source bounds.
- API unit: localization domain rules (freshness, collisions, permission check)
  and the administrative boundary tests.
- API e2e, dedicated database `dss_loc_test`:
  - `localization-registry` (17): registry behaviour and seed.
  - `localization-finalization` (11): invariants, collisions, concurrency,
    freshness and source bounds.
  - `localization-http-authorization` (5): guest, member, owner with every
    permission, and the public catalog through `/api/graphql` with the production
    boundary.
  - `audit` (2): unchanged.
- Migrations on an empty database: applied; schema drift check clean.
- Seed on an empty database and repeated seed: see the traceability document.

## Known limits

- Optimistic concurrency is not implemented; the last write wins.
- Key listing and coverage filter in memory after loading rows. Acceptable for
  the current catalog size; needs server-side filtering before the catalog grows.
- Concurrency tests assert outcomes (exactly one writer wins), not which one.

## Not done in this change

- LOC-09 locale-aware fallback in production. The experiment is in
  [LOC_02J_FALLBACK_EXPERIMENT.md](LOC_02J_FALLBACK_EXPERIMENT.md).
- LOC-10 SWC extraction check: not performed.
- Language deletion: blocked (see above).
- Command Deck UI, navbar switcher, bulk operations, CSV and AI translation,
  personal time zones, production catalog-source integration.

## Optimistic concurrency (LOC-04F)

Зміна існуючого запису вимагає `expectedVersion` (row revision) і `expectedGenerationId` (незмінний `id` рядка): `updateLocalizationLanguageName`, `setLocalizationLanguageActive`, `updateLocalizationKeySource`, `updateLocalizationKeyContext`, `deleteLocalizationKey`, `removeLocalizationTranslation`.

`saveLocalizationTranslation` вимагає передумови джерела для створення і оновлення: `expectedKeyGenerationId` (id ключа, який бачив редактор) і `expectedSourceVersion` (sourceVersion ключа). Токен самого перекладу (`expectedVersion` і `expectedGenerationId`) необов'язковий: без нього лише створення, оновлення потребує токен. Мутація повертає `AdminLocalizationTranslation!` з новим `version` і `generationId`. `removeLocalizationTranslation` повертає `Boolean!`; після видалення ключ перечитується через `adminLocalizationKeys`.

Невідповідність повертає `CONFLICT` з `reason`: `STALE_VERSION`, `GENERATION_CHANGED`, `RECORD_DELETED`, `ALREADY_EXISTS`, `SOURCE_CHANGED`. Повний контракт, порядок блокувань, ABA, тести і контракт UI: `LOCALIZATION_OPTIMISTIC_CONCURRENCY.md`.

## LOC-04G additions

- `adminLocalizationKeys(filter)`: `includeRetired` (default `false`). Retired keys are hidden unless requested. Paging and the total are computed in the database when no `status` filter is given.
- `adminLocalizationHistory(filter)`: append-only translation history, paged (`page`, `pageSize` up to 100), filtered by `keyCode`, `languageCode`, `action`. Requires `localization.history.read` and elevation. Returns `total`, `page`, `pageSize`, `items`.
- `adminLocalizationOverview`: aggregate counts for the Overview tab. Requires language and key permissions and elevation.
- Translation save on a retired key returns `CONFLICT` with `reason: KEY_RETIRED`.
