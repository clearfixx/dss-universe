# Localization web runtime: budget, failure classes, cache and invalidation

Scope: `apps/web/src/i18n/` (LOC-03D, LOC-03E, LOC-03G). Public contract only; no session data.

## Failure classes

| Kind          | Source                                                                                                         | Cache effect                                 | Stale allowed                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------- |
| `unavailable` | network error, timeout, aborted request, service down, any non-NOT_FOUND GraphQL error                         | entry kept                                   | yes, within `maxStaleMs` (300 s)                      |
| `not-found`   | GraphQL error with `extensions.code = NOT_FOUND` (locale not active)                                           | entry deleted                                | **no**                                                |
| `malformed`   | response that fails validation (wrong locale, bad version, bad shape, duplicate keys, non-list active locales) | nothing written                              | yes, within `maxStaleMs`, only as a transient failure |
| `budget`      | caller's remaining budget is zero or ran out while waiting                                                     | none; no network call started when already 0 | n/a                                                   |

Confirmed deactivation: a fresh `activeLocales` read that does not contain a locale removes that locale's entry and every in-flight read for it (`retainOnly`). A stale active list is reported as `confirmed: false`.

## Time budget

| Value            | Setting | Meaning                                                     |
| ---------------- | ------- | ----------------------------------------------------------- |
| Per HTTP request | 2000 ms | Hard timeout of one shared request (`AbortSignal.timeout`). |
| Per page render  | 3000 ms | Budget of one caller (one page render).                     |

- A caller waits at most its own remaining budget, then receives `budget`.
- A shared in-flight read is **not** cancelled because one caller ran out of budget. It runs until its own 2 s timeout, and other callers still get its result.
- A caller with no budget starts no network operation.
- Active locales and catalogs share the same mechanism. Sequential reads (active list, then catalogs) consume the same budget.

Verified against a real HTTP server that never answers (`localization-http.spec.ts`):

- a caller with a 400 ms budget leaves after about 400 ms;
- the HTTP request is still open at that point and is closed by its own timeout (about 1.5 s);
- the server detects the client disconnect on the response `close` event (not on the request body read).

## Fallback order

1. Valid published translation in the selected locale.
2. Valid published Ukrainian translation.
3. Bundled Ukrainian source (system keys only).

Each message's source locale is kept in `resolveMessages(...).sources` and used for formatting (see [LOCALIZATION_LOCALE_AWARE_FORMATTING.md](LOCALIZATION_LOCALE_AWARE_FORMATTING.md)). Regional fallback through the base language is not active. Keys without any valid text are omitted.

## Validation before caching

A response is written to the cache only after:

- `locale` equals the requested canonical locale;
- `version` is a safe positive integer;
- `messages` is a list of objects with string `key` and `value`;
- each `key` passes `isValidMessageKey`;
- a bundled key's value passes `validateTranslation` against its source; other values pass the ICU syntax check (no markup);
- no duplicate keys (the whole snapshot is rejected).

Single unsafe messages are skipped and counted. Keys that cannot be nested (one key is a prefix of another, such as `a` and `a.b`) are skipped deterministically in `nestMessagesSafely`: the shorter key is kept. Nesting never throws, so a bad catalog cannot break server rendering.

Malformed active-locale rows are skipped one by one; `uk` is always included.

## Cache

- Per process, in memory, keyed by canonical locale code. Each locale has its own entry.
- Fresh for `ttlMs` = 60 s. Active locales have the same TTL.
- Concurrent callers share one read (stampede protection), for catalogs and active locales alike.
- **Generation tokens:** a read that starts before `invalidate()` or `retainOnly()` writes nothing back, so it cannot restore a removed or invalidated catalog. The caller still receives its answer.
- Authoritative active-locale read (`activeLocales(budget, { authoritative: true })`): always a new request, never joins a shared read, never uses stale data. Used by the locale change action.

## Locale change

`setLocale` (server action) reads the active list **authoritatively**:

- If the API cannot confirm the list, the cookie is not written and the result is `unavailable`.
- If the locale is not in the confirmed list, the cookie is not written and the result is `not-active`.
- On success the cookie `dss_locale` is written (HttpOnly, SameSite=Lax, path `/`) and the visitor is redirected to a validated same-origin path.
- Failures are returned to the caller, not hidden. The fixture form shows them.

Rendering reads the cookie again and resolves it against the (possibly stale, marked) active list. A deactivated locale therefore falls back to `uk` within `ttlMs`.

## Propagation of a changed translation

- Each Web instance sees a change within at most `ttlMs` (60 s) after the API write. No push channel exists.
- Two instances converge independently. For up to 60 s they may show different text.
- Deactivation is visible in rendering after at most 60 s. The locale change action is immediate, because it is authoritative.
- In-process invalidation (`invalidate`) is available to code but not triggered by any external event yet.

## Not verified here

- Measured performance of cold and warm loads against `main` (see the traceability matrix).

## Measured behaviour (LOC-03 remediation)

- Steady state: no extra GraphQL calls per request inside the 60 s TTL. Cold start adds two catalog
  reads (active locales and the uk catalog), which are then cached.
- API unavailable: pages render with Ukrainian text (HTTP 200). Each affected request logs
  `[i18n] ... unavailable` without translation text. The log repeats on every request while the API
  is down. This is noise to be limited in LOC-06; it does not change the page.
- Numbers and method: `LOC_03_E2E_RESULTS.md`, section Performance.
