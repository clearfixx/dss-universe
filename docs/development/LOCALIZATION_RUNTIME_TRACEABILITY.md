# LOC-03 traceability (PR #387, continuation)

Spec: [LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md](LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md).

Rule: Done means implemented and verified by a test or a recorded run. Partly
done or unverified is not Done. Deferred items are not marked as implemented.

## Continuation review items

| # | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| R1 | Typed catalog snapshot (locale, version, messages) stored atomically | `localization-snapshot.ts`: `CatalogSnapshot`; `localization-gateway.ts` writes snapshot as one value per locale | `localization-snapshot.spec.ts`, `localization-gateway.spec.ts` | Done for the web cache. Old signature removed |
| R2 | Published Ukrainian fallback order: selected, published uk, bundled | `resolveMessages` | `resolveMessages priority` tests (3) | Done |
| R2 | Actual message locale kept until formatting | `resolveMessages(...).sources` | Test asserts `sources` | Done as data. Not yet used for formatting (see R5) |
| R2 | Direct fallback to uk is production policy; regional fallback not active | Only direct path is wired in `request.ts` | Code review | Done |
| R3 | Response validation before caching: locale, version, structure, safe keys, duplicates, malformed | `validateCatalogSnapshot`; cache writes only after validation | Validation tests (7); "never caches a malformed response" | Done |
| R3 | ICU validation kept in runtime | Bundled keys: `validateTranslation`; others: ICU syntax, no markup | Tests: invalid ICU and markup skipped | Done. Custom keys cannot be checked against their source on web |
| R4 | Timeout applied per request and as a total budget for sequential reads | `createBudget`, `signalFor` = min(2 s, remaining); total 3 s per render | Budget test; live HTTP test caps total at 400 ms | Done |
| R4 | Real cancellation against a slow HTTP server | `localization-http.spec.ts` with `createServer` that never answers | Server observes the aborted connection | Done |
| R4 | API outage does not block SSR for long | Worst case ~3 s, then Ukrainian fallback | Budget tests; `request.spec.ts` fallback tests | Partly: not measured under real SSR |
| R5 | Lint: exact cause of "outside base path" and no false "passed" | `src/graphql` holds only `.graphql` files; ESLint ignores them. `pnpm lint` (`eslint .`) covers `src/i18n` | `pnpm lint` exit 0; explicit `eslint src/i18n` exit 0; `eslint src/graphql` reports all files ignored | Done. `.graphql` files are not linted by design |
| E | Cache per locale, consistent version and messages | `LocalizationGateway` entries keyed by canonical locale | "isolates locales" test | Done |
| E | Bounded TTL | `ttlMs` 60 s | "re-reads after the TTL" | Done |
| E | Controlled invalidation | `invalidate(locale?)`, `retainOnly` | Invalidation test; disabled-locale test | Done (process-local) |
| E | Bounded stale use when API is down | `maxStaleMs` 300 s; malformed responses never cached | Stale tests | Done |
| E | Stampede protection | In-flight de-duplication | "deduplicates concurrent reads" | Done |
| E | No leakage between locales; no session dependency | Per-locale keys; public queries only | Isolation test; queries have no auth | Done |
| E | Change visible without web rebuild | Read from API at TTL expiry | Contract doc | Done with TTL delay (max 60 s per instance) |
| E | Document propagation and invalidation policy | `LOCALIZATION_WEB_CACHE_CONTRACT.md` | Document | Done |
| E | Several Web instances | Not tested | None | Not verified |
| F | Locale-aware runtime: root layout, Client Components, NextIntlClientProvider, SSR/hydration | Not implemented (per-message formatting not wired) | None | Not started |
| G | Locale selection: canonicalize, active check, safe cookie, reject invalid, no open redirect | `locale-selection.ts` (pure contract) | `locale-selection.spec.ts` (8 tests) | Done as contract. Server action and UI not implemented |
| G | Guest and authenticated user, redirect loops, flicker, hydration | Not implemented | None | Not started |
| H | SWC extraction experiment, install script, limits, LOC-06 recommendation | `tools/agent-helpers/loc-03h-swc-extraction/`; `LOC_03H_SWC_EXTRACTION.md` | Two byte-identical runs; fixtures cover Server, Client, dynamic, missing | Done as experiment. No automatic extraction integrated |
| Live API integration | Real public API queries | Tests use a GraphQL stub server over HTTP, not the Nest API | `localization-http.spec.ts` | Partly: stub, not the live API |
| Browser E2E | Locale switch, fallback, SSR | Not written | None | Not started |
| SSR and hydration | Server/Client consistency | Not verified | None | Not started |
| Performance | Main vs LOC-03, cold and warm, requests, payload size | Not measured | None | Not started |
| Activation gate | No non-uk activation, no production bypass | Server-side block unchanged; no demo languages in seed | LOC-02 tests | Done (inherited, not re-verified in web) |
| Full CI and Required Merge Gate on final HEAD | Pending | CI on PR #387 | Pending | Pending |

## Known gaps

- Web instances are not tested together; each caches independently.
- The live API is not exercised by a web test; the stub is a contract stand-in.
- Browser E2E, SSR/hydration and performance are open; their results must not be
  inferred from unit tests.
