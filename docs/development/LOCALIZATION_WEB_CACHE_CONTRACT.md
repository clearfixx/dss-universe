# Localization web runtime: budget, fallback, cache and invalidation

Scope: `apps/web/src/i18n/` (LOC-03D and LOC-03E). Public contract only; no session data.

## Time budget

| Value | Setting | Meaning |
|---|---|---|
| Per request | 2000 ms | Each read gets `min(2000 ms, remaining budget)` |
| Per page render | 3000 ms | All localization reads of one render share this budget |

Reads run in order: active locales first, then the selected and Ukrainian catalogs
in parallel. The budget caps the sequential total, so a slow API can delay a page by at
most about 3 s before the Ukrainian fallback is used.

Verified against a real HTTP server that never answers (`localization-http.spec.ts`):
the request is aborted at the timeout and the server observes the closed connection.

## Fallback order

1. Valid published translation in the selected locale.
2. Valid published Ukrainian translation.
3. Bundled Ukrainian source.

The actual locale of each message is kept in `resolveMessages(...).sources`. Formatting
uses it in LOC-03F; the runtime does not yet use it for rendering. Direct fallback to `uk`
is the production policy. Regional fallback through the base language is not active.

## Validation before caching

A response is written to the cache only after:

- `locale` equals the requested canonical locale;
- `version` is a safe positive integer;
- `messages` is an array of objects with string `key` and `value`;
- `key` passes `isValidMessageKey`;
- a bundled key's value passes `validateTranslation` against its source; other values pass
  the ICU syntax check (no markup);
- no duplicate keys (the whole snapshot is rejected).

Structural failures reject the snapshot. Single unsafe or invalid messages are skipped and counted.
Translation text is never logged; the log line carries the locale and the error name only.

## Cache

- Per process, in memory. Keys are canonical locale codes (`uk`, `en-US`, ...).
- Each locale has its own entry. No entry is shared across locales.
- Public data only. No session, no user identifier.
- Concurrent reads of one locale share one request (stampede protection).
- Fresh: `ttlMs` = 60 s.
- On API failure an expired entry is served for at most `maxStaleMs` = 300 s. After that the
  read fails and the fallback applies.
- An entry of a locale that is no longer active is removed (`retainOnly`).
- Explicit invalidation: `invalidate(locale)` or `invalidate()`. It is process-local.

## Propagation of a changed translation

- Each Web instance sees a change within at most 60 s after its next read
  (TTL). Instant invalidation is **not** implemented: there is no push channel
  between the API and Web instances.
- With several instances, each one converges independently; they may show the old text for up
  to 60 s at the same time.
- A deactivated language stops being served after the active-locales cache refresh (60 s).

## Not verified

- Behaviour with several real Web instances behind a load balancer.
- Measured cold and warm load times and their effect on SSR (performance is not measured yet).
