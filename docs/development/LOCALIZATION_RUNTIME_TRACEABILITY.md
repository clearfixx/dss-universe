# LOC-03 traceability

Spec: [LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md](LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md).

Status rule: Done means implemented and verified. Partly done or not verified is
not Done. Deferred items are not marked as implemented.

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| LOC-03A formatting experiment with real next-intl translators | `apps/web/src/i18n/experiments/locale-formatting.spec.ts`; [LOC_03A_FORMATTING_EXPERIMENT.md](LOC_03A_FORMATTING_EXPERIMENT.md) | 16 tests pass | Done for formatting rules. SSR, hydration and Server/Client Components not verified |
| Recommended runtime: carry message locale, format with its translator | Recommendation in LOC_03A | Defect reproduced in the experiment | Recommended, not implemented (LOC-03F) |
| LOC-03B fallback comparison | [LOC_03B_FALLBACK_POLICY.md](LOC_03B_FALLBACK_POLICY.md) | Analysis; chain tests in LOC-02J | Done as comparison. Regional fallback not activated (REG-08) |
| LOC-03C API integration (`localizationActiveLocales`, `localizationCatalog`) | `catalog-source.ts`; typed documents in `src/graphql/localization.graphql` | `catalog-source.spec.ts`, 13 tests pass | Partly done: unit level. No end-to-end run against the live API yet |
| LOC-03C canonical codes, defence in depth | `toActiveLocaleCodes`, `toFlatMessages`, `buildCatalog` | Unit tests; ICU validation in shared package | Done at unit level |
| LOC-03C no sensitive fields to the client | Public queries only; API contract excludes history, metadata, fingerprints, permissions | LOC-02 HTTP tests (public catalog open, admin denied) | Done for the queries used. Not verified in the browser |
| LOC-03D API unavailable, timeout, GraphQL error, malformed, empty, unknown, disabled locale | Errors propagate; request config falls back to `uk`; 2 s timeout | Unit: error propagation, NOT_FOUND, empty response, malformed entries | Partly done. Timeout behaviour not tested against a slow server; stale-cache policy not implemented |
| LOC-03D no full-text logging | Only counts and keys are logged (request config) | Code review of `request.ts` | Done by review, not by a test |
| LOC-03E catalog cache and invalidation | Not implemented. Requests use `no-cache` | None | Not started |
| LOC-03F runtime integration (root layout, Client Components, hydration) | Not implemented | None | Not started |
| LOC-03G locale selection contract | Not implemented | None | Not started |
| LOC-03H SWC extraction verification | Not implemented | None | Not started |
| Activation gate: non-Ukrainian languages blocked | Server-side block from LOC-02 unchanged; no demo languages in seed | LOC-02 e2e: activation of non-uk refused | Done (inherited). Not re-verified for LOC-03 runtime |
| Performance measurements (main vs LOC-03) | Not measured | None | Not started |
| Browser E2E tests | Not written | None | Not started |
| GraphQL validation | Codegen run; output additive | `pnpm graphql:codegen` | Done |
| Full CI and Required Merge Gate | Not run for LOC-03 yet | None | Pending |
| Pull request for independent review | Not opened | None | Pending |

## Known gaps

- `pnpm lint` on `apps/web` does not lint files under `src/i18n` and `src/graphql`
  (ESLint reports them outside the base path). Lint coverage for these files is
  unverified.
- `pnpm run typecheck` for the web app passes after rebuilding `@dss/design-system`;
  a stale design-system build caused unrelated errors before the rebuild.
- Each server render makes two localization requests (no cache). Measured cost is
  not known yet.
