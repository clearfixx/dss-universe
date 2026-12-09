# Localization registry API (LOC-02)

Status: implemented on `feat/localization-registry-api`, awaiting independent review.
Not merged. Not wired to the web app.

## What is in place

- Shared contracts: `packages/localization` (`@dss/localization`). Built as one
  CommonJS bundle with esbuild, because the ICU parser is ESM-only and Jest
  cannot load it directly.
- Data model: `localization_languages`, `localization_keys`,
  `localization_translations`, `localization_catalog_state`
  (migration `20261209100000_localization_registry`).
- Database invariants: Ukrainian is always active and primary and cannot be
  deleted; at most one primary language; a primary language is active; system
  keys cannot be deleted (they are retired); stored translation values are
  never blank; the catalog state is a singleton.
- Services: `LocalizationRegistryService` (audited writes) and
  `LocalizationCatalogService` (public read, idempotent system key sync).
- GraphQL: public `localizationCatalog(locale)`; admin queries and mutations
  guarded by `JwtAuthGuard`, `PermissionsGuard` and a per-operation permission.
- Permissions (owner-only by default, admin role unchanged):
  `localization.languages.manage`, `localization.keys.manage`,
  `localization.translations.manage`.
- Audit: every write records an `AuditRecord` in the same transaction; metadata
  holds keys, language codes and source versions, never translation values.

## Decisions enforced on the server

- Administration is disabled unless `LOCALIZATION_ADMIN_ENABLED=true`, until the
  Admin Session Boundary is ready.
- Only `uk` may be activated. Other languages stay disabled (LOC-09, LOC-10).
- A translation is published only while its fingerprint matches the key source;
  stale translations are excluded from the catalog, never deleted.
- A language in use by News or Research content cannot be deleted.

## Not done in this package

- LOC-02J fallback experiment: not run. Locale-aware fallback is still a
  blocker (LOC-09) and no experiment result is claimed.
- LOC-10 extraction check: not performed.
- Command Deck UI, navbar switcher, bulk operations, CSV/AI translation,
  personal time zones, production catalog-source integration: out of scope.
- Optimistic concurrency on translation writes: not implemented (last write wins).
- Web app still reads the bundled Ukrainian catalog only.

## Verification

- Shared package: unit tests (79) pass; build and lint pass.
- API: typecheck clean; localization unit tests (5) pass; e2e
  `test/localization-registry.e2e-spec.ts` (11) pass on the dedicated test DB
  `dss_loc_test`.
- Migrations: full chain applies to a fresh database; schema drift check is empty.
