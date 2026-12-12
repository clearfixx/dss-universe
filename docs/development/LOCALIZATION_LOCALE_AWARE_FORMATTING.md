# Locale-aware formatting (LOC-03F)

Status: implemented for the web runtime and verified by unit, SSR/hydration and browser tests (see the traceability matrix).

## Problem

The runtime resolves each message from its own source locale: a selected-locale value, a published Ukrainian value, or a bundled Ukrainian value. next-intl formats a whole page with one locale, so a Ukrainian fallback shown on an English page used English plural rules. For Ukrainian `few` and `many` forms, English rules never match, so the output was wrong (LOC-03A defect).

## Decision

Format each message with the **standard next-intl translator** of **its actual locale**. No own ICU engine. The interface locale does not change.

## Components

| Component                | File                                      | Role                                                                                                 |
| ------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Message tree             | `apps/web/src/i18n/message-tree.ts`       | Nests flat keys without throwing. Collisions are skipped deterministically.                          |
| Locale-aware translator  | `apps/web/src/i18n/dss-translator.ts`     | One `createTranslator` per source locale. `t(key, values)` routes each key to its source translator. |
| Server runtime           | `apps/web/src/i18n/dss-runtime.server.ts` | `getDssRuntime()` (per request, React `cache`), `getDssTranslations(namespace?)`.                    |
| Client provider and hook | `apps/web/src/i18n/dss-intl-provider.tsx` | `DssIntlProvider` (payload from the server), `useDssTranslations(namespace?)`.                       |
| Layout                   | `apps/web/src/app/layout.tsx`             | `html lang` = interface locale; provider wraps the app.                                              |

## Payload

`buildDssPayload` returns `{ locale, timeZone, partitions, sources }`:

- `partitions[sourceLocale]` contains only the keys whose text comes from that locale, nested. **Each key appears once**, so the catalog is not duplicated between locales.
- `sources[flatKey]` gives the source locale of each message.
- `timeZone` is `UTC` (display time zone is an owner decision; not personal).

The server and the browser build the same translators from the same payload. The output is the same on both sides, so hydration matches.

## Rules that are verified

- Active interface locale stays `en`; `html lang` stays `en`.
- English messages format with English rules.
- Ukrainian fallback in an English page formats with Ukrainian rules (`3 матеріали`, `11 матеріалів`).
- Numbers in an English message use English grouping; the date `timeZone` is pinned to UTC.
- Server Components (`getDssTranslations`) and Client Components (`useDssTranslations`) produce the same text.
- A change of ICU arguments in a Client Component re-formats the message without a new payload.
- A key without any source returns the key itself and does not throw.

## Not covered

- A per-message **interface** switch is not needed: the interface locale is one value per request.
- Custom keys that have no published Ukrainian value and no bundled text are not shown in the Ukrainian fallback. This is an open decision (see the traceability matrix, section "Open decisions").
