# LOC-03A: locale-aware formatting experiment

Status: experiment complete for the formatting rules. Runtime integration is LOC-03F.

Spec: [LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md](LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md), section 3.
Test: `apps/web/src/i18n/experiments/locale-formatting.spec.ts` (16 tests, real `createTranslator` from `next-intl` 4.16.4).

## What was measured

- Ukrainian plural categories `one`, `few`, `many`, `other` with values 0, 1, 2, 3, 5, 11, 21, 22, 25 (all 9 correct).
- English plural `one` and `other`.
- English `selectordinal` for 1, 2, 3, 4, 11, 12, 21, 22, 23 (all correct).
- Nested plural inside select.
- Named arguments.
- Number and date formatting against `Intl` with UTC.
- Fallback case: Ukrainian text rendered by the English translator.

## Result

The formatting rules come from the translator's locale, not from the text. For
the fallback case this is a defect:

| Translator | Message source | Count 2 renders as |
|---|---|---|
| `en` | Ukrainian (fallback) | `2 запису` (wrong; `other`) |
| `uk` | Ukrainian (fallback) | `2 записи` (correct; `few`) |

An English translator selects only `one` and `other`. A Ukrainian `few` or
`many` category is never reached, so the grammar breaks whenever the active
interface locale differs from the language of the displayed message.

## Conclusion for the runtime

Every message must carry its actual locale, and formatting must use the
translator of that locale. The active interface locale only decides which
message is shown.

Options compared:

1. Carry `locale` per catalog entry and keep one translator per message locale.
   Minimal change to the catalog contract (one field). Uses next-intl as is.
   **Recommended.**
2. Format all messages with the active translator and convert text to the active
   locale. Not possible without a custom ICU engine, which the spec forbids.
3. Publish only messages whose locale equals the active locale. Removes the
   fallback that the owner approved (direct fallback to `uk`). Rejected.

Option 1 is the simplest correct runtime. A custom ICU engine is not needed.

## Not verified by this experiment

- Server Components, Client Components, SSR and hydration. These need rendering
  in the Next.js runtime and are part of LOC-03F and the browser E2E tests.
- Date and time display in a user time zone (out of scope; UTC is pinned).
