# Localization registry API (LOC-02)

Status: remediation after Code Review PR #379 is implemented on `feat/localization-registry-api`.
Not merged. Not wired to the web app. Requires owner review.

## Sources

- Owner spec: [LOCALIZATION_COMMAND_DECK_SPEC.md](LOCALIZATION_COMMAND_DECK_SPEC.md)
- Catalog contract: [LOCALIZATION_CATALOG_CONTRACT.md](LOCALIZATION_CATALOG_CONTRACT.md)
- Owner decisions: [COMMAND_DECK_OWNER_DECISIONS.md](COMMAND_DECK_OWNER_DECISIONS.md)

## Components

- `packages/localization` (`@dss/localization`): ICU validation, message keys, locale codes, catalog merge, bundled Ukrainian system messages. Built as one CommonJS bundle (the ICU parser is ESM-only).
- Data model: `localization_languages`, `localization_keys`, `localization_translations`, `localization_catalog_state`, `localization_translation_history`.
- Services in `infrastructure/`:
  - `LocalizationRegistryService`: administrative operations.
  - `LocalizationCatalogService`: public read.
  - `system-key-sync.ts`: trusted system key synchronization.

## Administrative session boundary

- Every administrative operation first calls `AdminSessionBoundary.require`.
- Production binds `UnavailableAdminSessionBoundary`, which denies every call. There is no environment flag.
- Tests override the provider with `test/support/allowing-admin-session.ts`. That class checks permissions only and must never be imported from `src/`.
- Denied sensitive calls are written to the audit log with result `DENIED`.
- The Command Deck session module (password confirmation, idle lock, elevation) is a separate system package and is not part of this change.

## Languages

- Languages are created disabled. Translations can be written, read and removed for disabled languages.
- Disabled languages are never published; the public catalog and active locales list exclude them.
- Only `uk` can be activated in this release (LOC-09, LOC-10 blockers). Ukrainian cannot be deactivated or deleted.
- Language codes are canonical (`Intl.getCanonicalLocales`); `en-US` and `en-us` resolve to the same record.
- Language name is editable; the code is not.
- Coverage per language: total keys, fresh, stale, missing.
- Deletion preview is read-only: canonical code, name, translation count, dependencies per category (News, Research, user preferences), `canDelete: false` and the blocker list.

## Blocker: language deletion (not exposed)

Language deletion is not exposed by any API.

- Dependency counts run case-insensitively over `NewsArticle`, `NewsRevision`, `ResearchPage`, `ResearchManual`, `ResearchCollection`, `ResearchNavigationNode`, `ResearchSlugAlias`, `UserNotificationPreferences.emailLocale` and `OptionalEmailDelivery.locale`.
- A transaction cannot close the race: content created after the check, in another module, is not locked by the delete. PostgreSQL serializable isolation does not block it because the content module writes no row that the delete reads.
- Full protection needs foreign keys from the content tables to `localization_languages`. That changes News and Research contracts, so it is a cross-module decision for the owner.
- Until then the operation stays blocked, and the preview reports why.

## Keys and translations

- Admin key listing: search over key, Ukrainian source and any translation value; filters for namespace, origin (SYSTEM/CUSTOM), locale and status (FRESH/STALE/MISSING for that locale); pagination (max 100).
- Each key returns every translation with status, `invalid` (ICU check against the current source), source version, update time and actor.
- Custom keys: create, edit source (bumps the source version), delete with translations (history records `KEY_REMOVED`). Context is editable for any key.
- System keys: source is read-only in the API; only context is editable; deletion is refused (they are retired by synchronization).
- Translations are validated with ICU against the current source before saving.
- Publication requires status FRESH and a valid ICU translation; stale translations stay in the database.

## Translation history

- `localization_translation_history` is append-only at the database level: a trigger rejects UPDATE and DELETE.
- Each save or removal records the previous and new value, the source version, the actor and the related audit record id.
- Values live only in this table. Audit metadata keeps keys, language codes and source versions.
- Reading history requires `localization.history.read`, which only the owner holds by default.

## System key bootstrap and synchronization

- Runs from the database seed (`prisma/seed/localization-keys.seed.ts`), which is the repository's trusted bootstrap path. It runs on a fresh install and on each release that runs `db:seed`.
- It does not depend on the administrative API, on a user session, or on an HTTP request. No HTTP endpoint exists for it.
- Idempotent: an unchanged bundle changes nothing and does not bump the catalog version.
- Serialized by a transaction-scoped advisory lock (`pg_advisory_xact_lock`).
- Never deletes keys or translations. Removed system keys are retired; restored keys come back.
- Editorial Ukrainian values for system keys are stored as translations and survive synchronization; a changed bundled source makes them stale.

## Catalog consistency

- `publishedCatalog` reads the language, catalog version and messages in one REPEATABLE READ transaction, so the version matches the messages returned.

## Known limits

- Optimistic concurrency is not implemented; the last write wins.
- Key listing filters in memory after loading keys. Acceptable for the current catalog size; needs server-side filtering before the catalog grows.
- Coverage is computed in memory from all translations. Same limit.
- No HTTP-level tests for guest and member denial were added; guards are existing components covered elsewhere.

## Not done in this change

- LOC-02J fallback experiment: not run; locale-aware fallback is still blocker LOC-09.
- LOC-10 extraction check: not performed.
- Language deletion: blocked (see above).
- Command Deck UI, navbar switcher, bulk operations, CSV/AI translation, personal time zones, production catalog-source integration.

## Verification

- `@dss/localization`: unit tests and build.
- API: typecheck and lint clean; localization unit tests and authorization/static-pages unit tests pass.
- e2e `test/localization-registry.e2e-spec.ts` (17 tests) and `test/audit.e2e-spec.ts` pass on the dedicated database `dss_loc_test`, with the test administrative boundary override.
- Migrations: `20261209100000_localization_registry` and `20261210100000_localization_remediation`; drift check against the Prisma schema is clean.
