# LOC-03 traceability (PR #387, finalization)

Spec: [LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md](LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md).

Rules: **Done** = implemented and verified by a test or a recorded run. **E2E** = verified in the
browser against the real Web and the real API (see [LOC_03_E2E_RESULTS.md](LOC_03_E2E_RESULTS.md)).
A unit or stub test alone is not marked E2E. Anything not verified is not marked Done.

## Owner review items (LOC-03 Finalization)

| # | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| 1 | Locale-aware formatting: adapter over standard next-intl translators | `dss-translator.ts` (one `createTranslator` per source locale), `dss-runtime.server.ts`, `dss-intl-provider.tsx` | `dss-translator.spec.ts`, `runtime.spec.tsx`, E2E scenario 2, 3 | Done, E2E |
| 1 | Active interface locale and `html lang` stay `en` | `layout.tsx` uses the payload locale | E2E scenario 2 | Done, E2E |
| 1 | English messages use English rules; uk fallback uses uk rules | per-source translator routing | E2E scenario 2 (`Новин: 3 матеріали` in an en page) | Done, E2E |
| 1 | Server and Client Components behave the same | same payload, same translator code | `runtime.spec.tsx` hydration test; E2E client probe | Done (unit and browser) |
| 1 | Client ICU argument change re-formats | `useDssTranslations` with state | E2E scenario 3 | Done, E2E |
| 1 | SSR and hydration consistent | server markup equals hydrated markup | `runtime.spec.tsx`; no console errors in E2E | Done (unit), browser check without errors |
| 1 | UTC preserved | `DISPLAY_TIME_ZONE = UTC` in payload | `dss-translator.spec.ts` | Done |
| 1 | No duplication of large catalogs | payload partitions by source; each key once | `dss-translator.spec.ts` (partition test) | Done |
| 1 | No own ICU engine | next-intl `createTranslator` only | code review | Done |
| 2 | Failure classes: unavailable, timeout, service down, NOT_FOUND, deactivation, malformed | `localization-errors.ts`; `transport` maps GraphQL `NOT_FOUND` (Apollo 4 `errors` field) | `localization-gateway.spec.ts` (failure classification), `localization-http.spec.ts` | Done |
| 2 | Stale never used after confirmed NOT_FOUND or deactivation | entry deleted on NOT_FOUND; `retainOnly` on confirmed active list | gateway tests; E2E scenario 10 | Done, E2E |
| 2 | Active locales freshness for `setLocale` | authoritative read: no shared read, no stale | `localization-gateway.spec.ts`; E2E scenario 4, 9 | Done, E2E |
| 2 | API unavailable: cookie not changed on unconfirmed state | `applyLocaleChoice` returns `unavailable`; cookie written only on confirmed list | `locale-choice.spec.ts`; E2E scenario 6 | Done, E2E |
| 3 | Inflight invalidation race (catalog, invalidate, retainOnly) | generation tokens per locale and global epoch; in-flight entries dropped | `localization-gateway.spec.ts` ("inflight invalidation"), deterministic controlled transport | Done |
| 4 | Budget applied per caller on join; exhausted budget starts no network call | `callerWait`; `budget` error without request | gateway tests ("per-caller budget") | Done |
| 4 | Active locales deduplicated | shared `activeInflight` | gateway test "shares one active-locales read" | Done |
| 4 | Shared request not cancelled by one caller's budget | shared request timeout = `requestTimeoutMs` only | live HTTP test "leaves at its own budget" (server closes at 1.5 s, not at caller's 400 ms) | Done |
| 4 | Real total time verified | caller leaves at its budget; HTTP closed by its own timeout | `localization-http.spec.ts` | Done |
| 5 | Namespace collisions (prefix) do not break SSR | `nestMessagesSafely` replaces `unflattenMessages` in the runtime; skips colliding keys deterministically | `message-tree.spec.ts`, `dss-translator.spec.ts` | Done |
| 5 | Duplicate keys across catalogs of different versions | per-key priority resolution, then safe nesting | `dss-translator.spec.ts` | Done |
| 5 | Malformed active-locale rows | invalid codes skipped; non-list payload is `malformed` and not cached; `uk` always included | gateway tests ("malformed active-locales", "drops invalid active codes") | Done |
| 5 | Partly invalid messages | invalid messages skipped and counted; snapshot kept | `localization-snapshot.spec.ts` | Done |
| 5 | Priority order kept; no regional fallback | `resolveMessages` unchanged | `localization-snapshot.spec.ts` | Done |
| 6 | DI helper not exported as server action | `locale-choice.ts` (pure); `locale-action.ts` exports only `setLocale` | file layout; `locale-choice.spec.ts` | Done |
| 6 | Safe return path with encoded paths and normalization | decode up to 3 times; `URL` origin check; backslash and control characters refused | `locale-choice.spec.ts` (encoded `%2F%2F`, `%5C`, malformed encoding) | Done |
| 6 | Failure is not hidden from future UI | `setLocale` returns the result; redirect only on success | E2E scenario 4, 6 (`error:*` shown) | Done, E2E |
| 6 | Isolated test component; production Navbar not changed | `/i18n-fixture`, 404 unless `DSS_E2E_FIXTURES=1`; Navbar untouched | `git diff` of Navbar: none | Done |
| 7 | SWC experiment accepted as Windows evidence only | `LOC_03H_SWC_EXTRACTION.md` says so | document | Done as scoped |
| 7 | next-intl standard extraction and other platforms | **not done**: only Windows was run; standard extraction not reviewed | — | Not done |
| 7 | Manual catalog as source of truth; no automatic production generation | recorded in `LOC_03H_SWC_EXTRACTION.md` | document | Done |
| 8 | Live GraphQL integration with real API | real Nest API (`dist/src/main.js`) with test DB; browser drives `/api/graphql` | E2E scenarios 1–12 | Done, E2E |
| 8 | Browser E2E with real ICU messages | fixture page with plural, select, number | E2E results | Done, E2E |
| 8 | Guest scenarios | yes | E2E | Done, E2E |
| 8 | Authenticated user scenarios | **not done** in the browser; the cookie path is session-independent | — | Not verified |
| 8 | Server/Client Components | yes | E2E | Done, E2E |
| 8 | SSR/hydration | server and client markup equal (unit); no console errors in the browser | `runtime.spec.tsx`; E2E scenario 13 | Partly: no explicit hydration-mismatch probe in the browser |
| 8 | Locale-aware plural formatting | yes | E2E 2, 3 | Done, E2E |
| 8 | Cookie-based selection | yes | E2E 2, 4, 6, 7, 11 | Done, E2E |
| 8 | API outage and recovery | yes | E2E 5, 6, 7 | Done, E2E |
| 8 | Translation update without rebuild | yes, after TTL | E2E 8 | Done, E2E |
| 8 | Cache TTL and invalidation | TTL 60 s observed; `invalidate()` process-local, not triggered externally | E2E 8; cache contract | Done, E2E (TTL); invalidation tested in unit only |
| 8 | Deactivation scenarios | yes | E2E 9, 10 | Done, E2E |
| 8 | Two independent Web instances | yes (two processes on 3102 and 3103) | E2E 11, 12 | Done, E2E |
| 8 | Performance comparison with `main` | **not done** | — | Not done. No performance claim |
| 8 | Production activation gate | unchanged; API refuses non-uk activation; test DB enabled English by SQL only | API tests from LOC-02; E2E note | Done (inherited); not re-run in this package |
| 9 | Full CI and Required Merge Gate on final HEAD | **pending** after push | — | Pending |

## Open decisions for the owner

1. **Custom keys without a Ukrainian translation.** The Ukrainian catalog contains only explicitly
   published Ukrainian translations. The source text `sourceUk` of a custom key is not part of it.
   As a result such a key is shown as its key name under the `uk` interface (E2E run, `news.role`).
   Options: (a) require a published `uk` value for every custom key, (b) add `sourceUk` to the
   `uk` catalog in the API. Option (b) changes the public contract and is not made here.
2. **Per-message formatting for keys with no source in a page.** Not applicable now: all messages
   carry a source locale.
3. **Performance baseline.** Owner to decide how `main` is measured (separate build of `main`,
   same fixture, same machine).

## Known gaps

- Several Web instances share no cache. Each converges after its TTL (60 s).
- `invalidate()` is process-local and not triggered by any external event.
- SWC experiment: Windows only.
