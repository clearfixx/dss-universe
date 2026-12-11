# LOC-02 traceability (PR #379)

Scope: the 12 confirmed findings of the LOC-02 finalization review, mapped to
implementation, verification and status. Owner decisions are listed where the
owner must decide.

Sources:

- [LOCALIZATION_REGISTRY_API.md](LOCALIZATION_REGISTRY_API.md) (design and known limits)
- [LOCALIZATION_WEB_CATALOG_FOUNDATION.md](LOCALIZATION_WEB_CATALOG_FOUNDATION.md)
- [LOCALIZATION_COMMAND_DECK_SPEC.md](LOCALIZATION_COMMAND_DECK_SPEC.md)
- [COMMAND_DECK_OWNER_DECISIONS.md](COMMAND_DECK_OWNER_DECISIONS.md)

The "LOC-02 Finalization Part II" document was not present in the repository at
the time of this change. The matrix uses the review findings as the requirement
list.

## Findings

| #   | Requirement                                                                                                                 | Implementation                                                                                                                                                                                                                       | Verification                                                                                                                                           | Status                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 1   | Namespace collision protection (prefix and reverse prefix, System, Custom, retired; one lock for sync and custom mutations) | `findKeyPrefixCollision` in `domain/localization.rules.ts`; `lockKeyRegistry` (advisory lock `localization.key-registry`) used by `createCustomKey` and `syncSystemKeys`                                                             | Unit: prefix, reverse prefix, shared text prefix. E2E: sequential collision; concurrent colliding keys; concurrent identical keys; sync vs custom race | Done                                                  |
| 2   | Database invariants: Ukrainian rename, system key rename, origin change, catalog singleton delete                           | Migration `20261211100000_localization_invariants`: triggers `localization_keys_identity_guard`, `localization_languages_uk_identity_guard`, `localization_catalog_state_no_delete`. Service: `updateLanguageName` refuses Ukrainian | E2E against the database: rename, origin change, Ukrainian code and name, singleton delete                                                             | Done                                                  |
| 3   | Freshness uses `sourceVersion` as well as `sourceHash`; A -> B -> A goes stale                                              | `isTranslationFresh` used by catalog, key view and language coverage                                                                                                                                                                 | Unit: current, A -> B -> A, fingerprint mismatch. E2E: catalog and key status through the full sequence                                                | Done                                                  |
| 4   | Non-empty and bounded `sourceUk` at every layer                                                                             | `validateSourceMessage` (blank, 2000 characters, shared constant `MAX_SOURCE_LENGTH`); database check `localization_keys_source_check`                                                                                               | Package: 2 bound tests. E2E: service and database rejections                                                                                           | Done                                                  |
| 5   | LOC-02J locale-aware fallback experiment, no production integration                                                         | `tools/agent-helpers/loc-02j-fallback/experiment.cjs`; results in [LOC_02J_FALLBACK_EXPERIMENT.md](LOC_02J_FALLBACK_EXPERIMENT.md)                                                                                                   | Experiment run; output recorded                                                                                                                        | Done (experiment). Production fallback remains LOC-09 |
| 6   | System key seed on fresh install and upgrade                                                                                | `prisma/seed/localization-keys.seed.ts` via `prisma db seed`                                                                                                                                                                         | Manual runs on an empty database; repeated run is a no-op; simulated upgrade restores the bundled source and bumps the version. Results below          | Done (manual; not in CI)                              |
| 7   | Real concurrent tests, not only sequential                                                                                  | Four concurrency cases in `test/localization-finalization.e2e-spec.ts` using `Promise.allSettled`                                                                                                                                    | Assertions do not depend on which writer wins                                                                                                          | Done                                                  |
| 8   | Full traceability matrix                                                                                                    | This document                                                                                                                                                                                                                        | Review by the owner                                                                                                                                    | Done                                                  |
| 9   | PR description matches the implementation (no `LOCALIZATION_ADMIN_ENABLED`)                                                 | PR #379 body rewritten                                                                                                                                                                                                               | `gh pr view 379`                                                                                                                                       | Done                                                  |
| 10  | AGENT-CHAT entry in `coordination/codex-claude`                                                                             | Entry appended on top of `origin/coordination/codex-claude`                                                                                                                                                                          | Commit on the remote branch                                                                                                                            | Done                                                  |
| 11  | Permissions matrix and LOC-10 status                                                                                        | Sections below                                                                                                                                                                                                                       | This document                                                                                                                                          | Done. LOC-10 not performed                            |
| 12  | HTTP-level authorization: Guest, Member, production default-deny                                                            | `test/localization-http-authorization.e2e-spec.ts` through `/api/graphql` with the production boundary (no override)                                                                                                                 | Five cases, including owner with every localization permission, and an audit row with result `DENIED`                                                  | Done                                                  |

Seed evidence (item 6), against a fresh database `dss_loc_seed`:

- `prisma migrate deploy` applied every migration.
- `prisma db seed`: 2 system keys, catalog version 2, one `localization.keys_synced` audit row.
- Second `prisma db seed`: no change (version 2, still one audit row).
- Upgrade simulation: a system key source changed to an older text, then seed:
  source restored, `sourceVersion` 2, catalog version 3, one more audit row.

## Permissions matrix

| Permission                         | Operations                                                                                                                            | Default holders         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `localization.languages.manage`    | list languages with coverage, create, rename (not Ukrainian), activate or deactivate (only Ukrainian can be active), deletion preview | owner (automatic grant) |
| `localization.keys.manage`         | list and read keys, create custom key, change custom source, change context (any origin), delete custom key                           | owner                   |
| `localization.translations.manage` | save and remove translations                                                                                                          | owner                   |
| `localization.history.read`        | translation history with values                                                                                                       | owner                   |

- `admin` role: no localization permissions by default.
- Guest and member: denied every administrative operation.
- Public (no authentication): `localizationActiveLocales`, `localizationCatalog`.
- Every administrative operation first passes the administrative session boundary.
  Production binds `UnavailableAdminSessionBoundary`, which denies all of them.
  Denials are audited with result `DENIED`.

## Blockers and owner decisions

| Item                                       | Status                                         | Owner decision needed                                                                                             |
| ------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Language deletion                          | Not exposed. Preview reports dependencies only | Add foreign keys from News and Research tables to `localization_languages`. This changes those modules' contracts |
| Administrative session boundary            | Unavailable in production; tests override it   | Command Deck session boundary (separate module)                                                                   |
| LOC-09 locale-aware fallback in production | Not implemented                                | Approve the fallback rules after the experiment                                                                   |
| LOC-10 SWC extraction check                | Not performed                                  | Schedule the extraction check before automatic key extraction                                                     |
| Optimistic concurrency on edits            | Not implemented; last write wins               | Confirm whether the Command Deck needs version tokens                                                             |

## Owner decisions (approved, PR #379 review)

| ID     | Decision                                                                                                                             | Consequence for LOC-03                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| REG-01 | Physical deletion of languages stays blocked                                                                                         | No delete API; unchanged                                          |
| REG-02 | No FK from News or Research to the localization registry. Localization Interface and Content Language have separate responsibilities | Content language is not derived from the registry                 |
| REG-03 | Admin Session Boundary is a separate system-wide package                                                                             | LOC-03 does not implement it; production keeps default-deny       |
| REG-04 | The real locale-aware formatting experiment moves to the start of LOC-03                                                             | Tracked as LOC-03A; LOC-02J does not count as formatting evidence |
| REG-05 | SWC extraction must be verified in LOC-03 before any other language is activated                                                     | Tracked as LOC-03H                                                |
| REG-06 | Optimistic concurrency is required before productive administrative editing                                                          | Not implemented in LOC-02; required before Command Deck editing   |
| REG-07 | The current owner-only permissions matrix is accepted                                                                                | Matrix above stands                                               |
| REG-08 | Regional fallback through the base language is researched in LOC-03; final policy needs owner approval                               | Not activated as production policy                                |

Rule from the owner: deferred requirements must not be marked as implemented.

## Residual LOC-02 requirements carried into LOC-03

| Requirement                                           | Carried to                          | Status at transfer          |
| ----------------------------------------------------- | ----------------------------------- | --------------------------- |
| Formatting experiment with real next-intl translators | LOC-03A                             | Not done                    |
| SWC extraction verification                           | LOC-03H (REG-05)                    | Not done                    |
| Regional fallback policy comparison                   | LOC-03B (REG-08)                    | Not done                    |
| Optimistic concurrency before administrative editing  | REG-06, before Command Deck editing | Not done                    |
| Language physical deletion                            | REG-01, stays blocked               | Blocked by decision         |
| Admin Session Boundary                                | REG-03, separate package            | Not done in this repository |
| Locale-aware production fallback (LOC-09)             | LOC-03B, owner approval required    | Not done                    |
| Activation criteria for other languages (LOC-10)      | LOC-03H and Activation Gate         | Not done                    |
