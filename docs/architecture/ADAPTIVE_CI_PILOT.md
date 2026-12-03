# DSS Adaptive CI

## Execution policy

- PR-only Adaptive PR validation classifies the complete base-to-head diff once. Draft frontend scope calls reusable development checks; docs-only runs classification. Draft full scope invokes full checks for early feedback. Converting to draft skips expensive jobs but Required Merge Gate still runs and rejects draft state.
- Manual Adaptive development checks runs Fast, optionally Integration. Fast selects @dss/web and its transitive workspace dependencies using --filter=@dss/web... for lint, types, tests and build; packages without a task do not execute that task. Integration uses existing Chromium smoke tests, zero retries and two workers. No special pilot branch triggers remain.
- Ready PRs always select Full: quality, native, containment. Unknown paths, backend, lockfile, schema, GraphQL and CI changes select full. Required Merge Gate is PR-only, always runs and requires successful full evidence. Fast is not merge evidence.
- Main/develop pushes retain standalone full checks. Main uses distinct concurrency groups per run, so new main pushes do not cancel older runs; develop keeps latest-only policy. This does not guarantee runner availability or completion.

## Observed benchmark (2026-12-01, before hardening)

| Scope | Elapsed | Evidence |
| --- | --- | --- |
| Legacy quality job | 15m32s | DS-02 baseline |
| Fast including classification | 1m38s | f9652267 |
| Integration including fast | 3m13s | f9652267 |
| Full quality job | 17m26s | 2f12a2fe |
| Post-merge Full quality | 19m05s | e50050a3 |

Different scopes are not equivalent. PR #330 merged after passing all executed checks; main e50050a3 passed eight checks after macOS retry. Hardening timings require new evidence.

## Active merge protection

Ruleset 28496431 protects default branch: PR required, strict up-to-date, Required Merge Gate from GitHub Actions, no bypass, force push or deletion, zero approvals. Changes to .github/ and scripts/ci/ require explicit owner approval before merge. This is an operational agreement, not technical isolation from authorized contributors rewriting CI. Preserve branch-specific checks during integration. Do not merge on fast, skipped or stale evidence.

## Remaining limitations

Path classifier is not complete dependency graph. Mixed long-lived PRs select full. No scheduled full or isolated API E2E parallelism. Strict up-to-date may cause repeated checks; intentionally retained. Runtime deprecation and runner availability remain follow-ups. Validate hardening on exact PR revision before merging.
