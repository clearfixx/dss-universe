# LOC-02J: locale-aware fallback experiment

Status: research only. Nothing from this experiment is wired into the API,
the web app or the catalog.

Script: `tools/agent-helpers/loc-02j-fallback/experiment.cjs`
Run: `node tools/agent-helpers/loc-02j-fallback/experiment.cjs` (after
`pnpm build` in `packages/localization`).

## Question

For a requested locale, walk the chain `requested -> base language -> uk`.
For each key, take the first value that passes ICU validation against the
current Ukrainian source. Check whether each level answers as expected and
whether invalid translations are caught before they reach a message.

## Setup

- Bundled Ukrainian system messages: 2 keys, no ICU arguments.
- Synthetic keys added inside the script only: a greeting with `{name}`, and a
  plural with `{count, plural, ...}`.
- Simulated published catalogs: `en` (one valid and one invalid translation),
  `en-US` (one valid override).

## Result

| Requested | Chain | Answered by | Rejected |
|---|---|---|---|
| `en-US` | en-US, en, uk | en-US 1, en 1, uk 2 | en plural translation (plural dropped) |
| `en` | en, uk | en 2, uk 2 | en plural translation |
| `uk` | uk | uk 4 | none |

The invalid `en` plural (`Found {count} items`) was rejected with the reason
`argument "count" must be plural, found simple`. The key then resolved to the
Ukrainian source. No invalid message reached the output.

## Conclusions

- The chain works with the existing ICU validator and needs no new rules for
  argument and plural checks.
- Per-level validation is required. Validating only the final result would hide
  which level failed.
- Plural forms for other languages are not covered by this experiment. The
  validator checks structure against the Ukrainian source, not the plural rules
  of the target language. This matches the known limitation recorded in the
  catalog contract (LOC-09 blocker).

## Not done

- No production integration (per the owner's instruction).
- No plural-category check for English or other target languages.
