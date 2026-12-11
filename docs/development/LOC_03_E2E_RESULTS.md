# LOC-03 end-to-end run (browser, real Web and real API)

Date: 2026-12-11. Environment: Nest API (production build, `node dist/src/main.js`) on
127.0.0.1:3101; Next.js production build on 127.0.0.1:3102 and 127.0.0.1:3103 (two
independent processes); Redis 127.0.0.1:6390; PostgreSQL test database `dss_loc_test`
on 127.0.0.1:5635 (disposable, separate from the other agents' databases).

Data was prepared by `tools/agent-helpers/loc-03-e2e/seed-e2e.cjs`. The helper refuses
any database other than `dss_loc_test` on 127.0.0.1:5635.

**Deviation to know about:** the helper activates English with a direct SQL write. The API
correctly refuses non-Ukrainian activation (`NON_UK_ACTIVATION_BLOCKED_MESSAGE`). The write
exists only to exercise the runtime in a disposable database. No production path was changed.

Fixture route `/i18n-fixture` returns 404 unless the server runs with `DSS_E2E_FIXTURES=1`.
It is not linked from the product UI and is not in the Navbar.

## Scenarios and results

| # | Scenario | Expected | Observed |
|---|---|---|---|
| 1 | Guest, no cookie | interface `uk`, `html lang="uk"` | as expected |
| 2 | Guest chooses English (server action) | `lang="en"`, en message in English, uk fallback with uk rules | `lang="en"`; `Role: Administrator`; `Total 1,234` (en grouping); `Новин: 3 матеріали` (uk plural rule, not the en `матеріалу`) |
| 3 | Client ICU argument change (count 3 to 11) | re-format without reload | `Новин: 11 матеріалів` |
| 4 | Choose inactive `de` | rejected, cookie unchanged | `error:not-active`; page stays `en` |
| 5 | API down: reload with cookie `en` | page renders, no crash | 200; `en` served from the stale snapshot (within 300 s) |
| 6 | API down: choose `uk` | rejected as unavailable, cookie unchanged | `error:unavailable`; page stays `en` |
| 7 | API back: choose `uk` | accepted | `lang="uk"` |
| 8 | Translation changed in DB, no web rebuild | visible after TTL, not before | immediately after change the old text; after about 65 s `Role: Chief administrator` |
| 9 | English deactivated in DB; choose `en` | rejected at once (authoritative read) | `error:not-active` |
| 10 | Reload with cookie `en` after deactivation | fallback to `uk` | `lang="uk"`, `serverLocale="uk"` |
| 11 | Reactivate English; choose `en` on instance 3102 | cookie honoured by instance 3103 | 3103 shows `lang="en"` and the same English text |
| 12 | Two independent Web processes | same data after TTL | both show `Role: Chief administrator` |
| 13 | Hydration | no console errors | no error entries in the browser console during these runs |

## Not covered by this run

- **Authenticated user.** Only guest sessions were driven in the browser. The locale choice reads
  only the cookie and does not depend on the session, so the code path is the same. This is
  not a verified browser result.
- **Performance comparison with `main`.** Not measured. The fixture does not exist on `main`,
  and no matched load test was run. No performance claim is made.
- **Production activation gate** was not re-run here. It is covered by the API tests from LOC-02
  (`localization-http-authorization.e2e-spec.ts`, `localization-finalization.e2e-spec.ts`).
- **Language-switcher UI in the Navbar.** Not added, as required. The fixture form is the only
  caller of the action.

## Known gaps observed during the run

- A custom key without a published Ukrainian translation (`news.role`, `news.total` in this
  dataset) is shown as its key name under the `uk` interface. The Ukrainian catalog holds only
  explicitly published Ukrainian translations. See the open decision in the traceability matrix.
- Formatting with the source locale is correct (scenario 2). The previous defect is closed
  for messages that have a source locale in the payload.
