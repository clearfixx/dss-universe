# DSS Adaptive CI — baseline and safety contract

## Baseline (2026-12-01)
Measured successful DS-02 commit 4eb8ee32bd9ad2c5da87eae2d6a0a1faa4937c39.
Quality job 932 seconds; API E2E approximately 642 seconds (69%); unit coverage 121s; lint 47s; typecheck 24s; build 33s. Step durations inferred from consecutive log start timestamps. Native Windows 228s, macOS 226s, Ubuntu 64s; web smoke 103s; API watch 98s; audit 42s; containment Windows 77s, Ubuntu 40s. macOS started late after manual rerun; elapsed time across jobs 33m14s, not a typical queue benchmark.

## Safety contract
- Existing full checks remain unchanged until replacement is tested.
- Draft PR fast checks use dependency-aware scope; unknown paths, global configuration, lockfile and CI changes fail closed to full checks.
- Compare complete PR changes against base, not just last push. Use trusted base/head refs and full history; classification errors require full checks.
- Ready-for-review and subsequent non-draft updates run full checks; main/develop pushes remain full. Explicit manual full run and scheduled full checks are planned.
- Required merge gate must fail on draft, missing, skipped, cancelled or failed required full jobs. Full evidence must correspond to current PR revision and base. Do not use path-filtered required workflows.
- Preserve existing security, storage/native, migration/drift, coverage, GraphQL and E2E checks. No weakening of test policy.
- Remote cache and parallelism require separate validation; database-dependent tests must not reuse unsafe cached results.
- Owner confirmed no classic branch protection and no repository rulesets. Connector lacks Administration permission. Owner will configure protection only after validation; no direct main updates or merge without approval.

## Implementation order
CI-OPT-00 baseline; 01 scope policy and tests; 02 fast checks; 03 integration; 04 full and merge gate; 05 cache/parallelism; 06 negative-path regression; 07 benchmark/docs; 08 owner-configured repository protection.
