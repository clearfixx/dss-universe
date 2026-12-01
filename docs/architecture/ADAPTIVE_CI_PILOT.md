# Adaptive CI pilot usage

## Execution policy

- Adaptive CI pilot provides draft frontend feedback, manual integration dispatch and pilot branch push checks.
- Adaptive PR validation is PR-only. Full scope invokes the existing reusable full workflows; Required Merge Gate always runs and rejects drafts or missing successful evidence.
- Main/develop pushes retain standalone full validation.
- Classification uses the complete PR diff. Unknown paths, backend, lockfile, GraphQL and CI changes select full. Non-draft PRs always select full.
- The classifier is a path policy, not a complete dependency graph. Fast feedback is not merge evidence.
- Integration runs existing Playwright smoke tests with zero retries and two workers, not backend integration. Manual dispatch becomes available after default branch integration.

## Observed benchmark (2026-12-01)

| Scope | Elapsed | Evidence |
| --- | --- | --- |
| Legacy quality job | 15m32s | DS-02 baseline |
| Fast including classification | 1m38s | f9652267 |
| Integration including fast | 3m13s | f9652267 |
| Full quality job | 17m26s | 2f12a2fe, ready PR 330 |
| Retried web smoke | 1m48s | job 142748211627 |

Different scopes are not equivalent benchmarks. Full coverage is retained. Ubuntu package downloads failed before browser tests on one attempt; retry succeeded. Draft gate rejected successful full evidence as intended; ready gate passed after retry (job 142749620484).

## Merge protection acceptance

The PR-only workflow separates the required status from push/manual skipped jobs. Validate the new revision before configuring protection. Require the exact Required Merge Gate check from GitHub Actions, require PR and up-to-date base, block force pushes and deletion. No permanent bypass. Do not merge until owner approval. Rules are not active yet. Verify unique check name and mandatory full reusable jobs. Workflow edits require review; this pilot does not protect against an authorized contributor rewriting the gate itself.

## Remaining limitations

No complete dependency graph, scheduled full run or isolated API E2E parallelism yet. Mixed long-lived PRs select full. The new PR-only gate requires exact-revision validation. Action runtime deprecation and runner package availability remain follow-up items.
