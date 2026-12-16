# LOC-04G Traceability: Localization Center production integration

Status legend: **Done** = implemented and covered by an automated test that passed on
this branch. **Partial** = implemented with a known residual. **Open** = not verified
in this package. Evidence paths are relative to the repository root.

Browser end-to-end runs and visual acceptance screenshots are **not part of this
evidence set** (see "Not verified" below). Owner Visual Acceptance is pending.

## G1: secure production binding

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Production binds `AdminSessionBoundaryImpl`, not the unavailable stub | `apps/api/src/modules/localization/localization.module.ts` | `localization-admin-boundary.e2e-spec.ts` "binds the production boundary" | Done |
| Guest is denied (UNAUTHENTICATED) | boundary + `AdminEligibilityGuard` | boundary "denies a guest without a token" | Done |
| Ordinary user denied (FORBIDDEN) | eligibility guard | boundary "ordinary signed-in user" | Done |
| Eligible admin without localization permission denied | permission guard | boundary "lacks the localization permission" | Done |
| Owner without elevation denied (ADMIN_ELEVATION_REQUIRED) | `AdminElevationGuard` | boundary "owner-level administrator without elevation" | Done |
| Owner with all localization permissions denied in production (no bypass) | no test double bound | `localization-http-authorization.e2e-spec.ts` "owner with every localization permission" | Done |
| Expired elevation denied | elevation lifecycle | boundary "elevation has expired" | Done |
| Idle-only and absolute-only expiry denied | timestamp model | boundary "idle expiry alone", "absolute expiry alone" | Done |
| Manual lock denied | elevation lock | boundary "after a manual lock" | Done |
| Missing / forged / foreign-Origin CSRF denied | `AdminCsrfGuard` | boundary CSRF cases; `admin-operations-authorization.e2e-spec.ts` "foreign Origin" | Done |
| Revoked main session (logout) denied | session check | boundary "after the main session is revoked" | Done |
| Authority version change denied | authority check | boundary "authority version changes" | Done |
| Storage/elevation check failure fails closed | service fail-closed | boundary "fails closed when the elevation check itself fails", "store reports unavailable" | Done |
| Denial writes nothing (mutation) | guards run before service | boundary "denies a key-creation mutation without elevation and writes nothing" | Done |
| Transport guard on every administrative query | `RequireAdminOperation()` on language, key, history queries | `localization-http-authorization.e2e-spec.ts`, `admin-operation-transport.e2e-spec.ts` | Done |

Residual: the storage-unavailable case maps to `SERVICE_UNAVAILABLE` at the transport
layer and to a denial at the service layer. Both fail closed; the code differs by layer.

## G2: typed data layer on the real API

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| No fixtures or mocks in the production path | `apps/web/src/features/localization-center/localization-center-data.ts`, transport server-only | `localization-center-transport.spec.ts` (mocks `adminGraphql` only in tests) | Done |
| Admin GraphQL goes through CSRF query then header-protected call | `localization-center-transport.ts` | transport spec | Done |
| Fail-closed on missing token | transport | transport spec | Done |
| Failures classified into typed outcomes | `classifyFailure` | `localization-center-model.spec.ts` | Done |
| Conflict details limited to an allowlist | `admin-graphql.ts` `SAFE_CONFLICT_DETAIL_KEYS` | `admin-elevation` specs | Done |

## G3: Overview and Languages

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Real aggregates from the database | `adminLocalizationOverview` query | boundary "returns counts that match the database" | Done |
| Ukrainian source is not shown as untranslated | `summarizeLanguages` treats primary as source | `localization-overview-model.spec.ts` | Done |
| AI placeholder disabled with "Скоро" | `localization-overview.tsx` | `localization-overview.spec.tsx` | Done |
| Editorial coverage marked unavailable, not invented | `editorialCoverage: "UNAVAILABLE"` | overview model spec | Done |
| Activity chart marked not connected | presentational note | overview spec | Done |
| Language create, rename, activate, deletion preview (read-only) | `languages-manager.tsx` | boundary "allowed create language"; `localization-finalization.e2e-spec.ts` | Partial (UI not browser-tested) |

## G4: Translation Workspace

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Server-side pagination and filters | `listKeys` count + skip/take when no status filter | boundary "pages the key list in the database" | Partial: status filter pages in memory |
| Selection stable across refetch (URL key) | `translation-workspace.tsx` | code review only | Partial |
| ICU validated, preview in translation locale | `icu-preview.ts` (next-intl) | `icu-preview.spec.ts` | Done |
| Optimistic concurrency tokens on save | `buildSaveInput` | `localization-translation-editor-model.spec.ts`; concurrency suite 29/29 | Done |
| Conflict keeps the unsaved draft | `stateAfterFailure` | `translation-editor.spec.tsx` | Done |
| SOURCE_CHANGED requires source review before adopting | `acceptServerState` | `translation-editor.spec.tsx` | Done |
| No force overwrite | no force path in actions | code review | Done |
| Retired key reports KEY_RETIRED conflict | `localization-registry.service.ts` | concurrency suite; `localization-center-model.spec.ts` | Done |
| Unsaved-changes confirmation on navigation | `dirty-guard.tsx` | `dirty-guard.spec.tsx` | Done |

## G5: Key Registry and History

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| CUSTOM keys create, edit source and context, delete with confirmation | `key-registry.tsx` | `key-registry.spec.tsx`; boundary key tests | Done |
| SYSTEM keys read-only | `key-registry.tsx` | `key-registry.spec.tsx` | Done |
| Retired keys hidden by default, read-only | `includeRetired` filter | boundary "hides retired keys by default" | Done |
| History append-only, read-only, protected | `adminLocalizationHistory` (history permission + elevation) | boundary "denies the history page", "bounded history page" | Done |
| Edits use row tokens | `updateLocalizationKey*Action` | concurrency suite | Done |
| No browser-storage drafts | no `localStorage` in localization code | code review (grep) | Done |

## G6: acceptance

| Requirement | Status | Note |
|---|---|---|
| Security acceptance on the production path (API layer) | Done | boundary 26/26; full localization e2e 96/96 before the last test addition |
| Browser E2E on isolated PostgreSQL and Redis | Partial | run on isolated API :3101, web :3100, dss_test DB; see "Browser acceptance run" |
| Visual acceptance at 1536, 1440, 1280, 768, 390 (no horizontal overflow) | Partial | overflow measured on all 5 tabs at all widths after fix; screenshots shown in session only, not saved to repo; owner Visual Acceptance pending |
| Lock clears protected UI data in the browser | Done | lock shows the gate without data (browser run) |
| No SSR or cache leak of protected data | Partial | pages read the auth cookie per request; no cache layer added; not verified with a production build |
| Full CI and Required Merge Gate | **Open** | pending push |
| Independent Code Review and Security Review | **Open** | required before merge |

## Browser acceptance run

Environment: isolated API (port 3101) and web dev server (port 3100) on the dss_test database; test accounts from `tools/agent-helpers/loc04g-browser/seed-users.mjs`. Both servers were stopped after the run.

| Scenario | Result |
|---|---|
| Owner signs in, elevation gate, overview shows real counts | Pass |
| Languages: create inactive `de` | Pass |
| Registry: create CUSTOM key | Pass |
| Translation: invalid ICU blocks save (error shown, save disabled) | Pass |
| Translation: valid save, status becomes FRESH | Pass |
| Two tabs: second tab saves over newer version | Conflict shown, draft kept, save refused (pass) |
| Lock administration | Gate shown, no protected data (pass) |
| Ordinary user opens admin localization | 404 (pass) |
| Admin without localization permission | "Недостатньо прав", no data (pass) |
| Unsaved-changes guard, actual browser dialog | Not exercised (unit test only) |
| Language activation of non-uk, deletion preview | Not exercised |
| SOURCE_CHANGED, ABA, re-elevation, session expiry in UI | Not exercised |
| Browser-level screenshots saved as files | Not saved (inline only) |

Defects found and fixed during the run:

1. **Conflict panel mislabelled the server value.** It showed the value loaded on the page as "Актуальний на сервері", while the server held a newer value. Relabelled to "Значення, завантажене на цій сторінці (може бути застарілим)". The conflict contract does not carry the current value; loading it is done by "Завантажити актуальну версію". Residual: a sharper fix would return the current value in the conflict details.
2. **Registry tab overflowed horizontally at 768 px.** The four-column create form and five-column filters forced a width on md. Changed to three columns on md and the full layout at xl.

## Not verified in this package

- The 23 prototype browser scenarios; the rows marked "Not exercised" above.
- Production build of the web app with the new routes.
- Status-filter paging is still in memory; it must move to the database.
- Editor and registry lifecycle under manual lock and re-elevation in a real browser.
