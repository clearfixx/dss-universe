# LOC-03B: fallback policy comparison

Status: analysis and comparison. Regional fallback is **not** activated as a production policy (REG-08: final policy needs owner approval). The approved direct fallback to `uk` stays in force.

## Variants

- **A: direct.** requested locale → `uk`. Example: `en-US → uk`.
- **B: through base language.** requested locale → active base language → `uk`. Example: `en-US → en → uk`. The intermediate language is used only if it is active and its catalog is available.

## Common requirements (both variants)

- Deterministic: the same inputs give the same chain and result.
- ICU check of every candidate against the current Ukrainian source.
- Stale translations are rejected (sourceHash and sourceVersion, see `isTranslationFresh`).
- Invalid translations are rejected.
- No cycles: the chain is built from distinct codes and always ends at `uk`.
- A message is formatted in its actual locale (LOC-03A).
- A published valid Ukrainian value takes priority over the bundled Ukrainian source (LOC-08).

## Comparison

| Aspect | A: direct | B: through base |
|---|---|---|
| Chain length | at most 2 | at most 3 |
| Needs extra catalog fetch | no | yes, when the base language is active |
| Requires `en` catalog to be published | no | yes, otherwise falls to `uk` |
| Behaviour for `en-US` without `en` | `uk` | `uk` |
| Behaviour for `en-US` with `en` | `uk` (ignores `en`) | `en` text, then `uk` |
| Risk | English-speaking visitors see Ukrainian where an `en` value exists | Chain grows; more catalogs to cache and invalidate |

Experiment evidence for the chain itself is in
[LOC_02J_FALLBACK_EXPERIMENT.md](LOC_02J_FALLBACK_EXPERIMENT.md): per-level ICU
validation rejects an invalid `en` translation and falls to `uk`, and the chain
works without cycles.

## Recommendation

Keep A as the production policy (already approved). Document B as the
candidate for regional fallback. Activating B needs owner approval because it
changes which text visitors see when a regional locale has no own translation.
The owner decides after this comparison.
