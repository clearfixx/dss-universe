# Research Lab backend acceptance evidence

This document records the Phase 11 backend evidence against the accepted
[Research Lab matrix](PHASE_11_RESEARCH_LAB_BRAINSTORM.md). The separate
verification UI, generated frontend client and critical browser flows require
frontend integration before the whole phase can be accepted. The active App
Shell frontend branch is outside this backend work.

## Functional and security matrix

| Area                      | Backend evidence                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| History and concurrency   | `research-lab-commands.e2e-spec.ts` covers draft compare-and-swap, concurrent Guardian decisions, self-publication, immutable rollback, historical contributor attribution, competing slug claims and tombstone audit. `research-lab-foundation.e2e-spec.ts` checks database pointer, slug and audit constraints.                                                                                                                                   |
| Authorization and privacy | Command and delivery E2E cover private drafts, current audience and trusted groups, Guardian revocation, protected page search and comment history, hidden Media, restricted navigation and related targets. Activity, review, subscription and mention feeds resolve current Research Lab access when read.                                                                                                                                        |
| Media                     | Command E2E covers READY ownership and references for LOCAL and S3, cover and inline files through draft/revision transitions, and cleanup races. Delivery E2E serves only files of the viewer-visible published revision.                                                                                                                                                                                                                          |
| Interactions              | Delivery E2E covers Wiki comments and history under audience changes; shared InteractionTarget policy, child targets, pagination, tombstones and sanctions are exercised by the Research Lab and shared interaction suites in the full quality gate.                                                                                                                                                                                                |
| Search and SEO            | Delivery E2E covers exact viewer-safe counts/facets, Unicode and pattern input, deep pages, publication snapshot, related content, redirects and sitemap. The 66-visible-page Search corpus captures PostgreSQL plans.                                                                                                                                                                                                                              |
| Events and recovery       | Canonical publication facts drive Activity, subscription and mention inboxes and qualified rewards. Worker PostgreSQL replay tests cover idempotency; `consumer-identity-boundary.e2e-spec.ts` covers failed BullMQ job retry and `core-outbox-audit.e2e-spec.ts` covers stale Outbox claim recovery. The [operations runbook](PHASE_11_RESEARCH_LAB_OPERATIONS.md) gives ID-scoped review repair, cursor inspection, queue retry and audit lookup. |
| API and quality           | The API schema is generated with the backend GraphQL resolvers. Required Merge Gate runs migrations, zero schema drift, format, lint, typecheck, unit/API E2E, architecture, dependency audit and builds before each backend PR is merged. Frontend generated-client parity and browser acceptance remain separate.                                                                                                                                 |

## Performance baseline

The delivery E2E corpus contains 67 pages, of which 66 are public, plus 65
revisions on one page. It executes the real Search, browse, history and diff
paths and reruns their captured SQL through `EXPLAIN (ANALYZE, BUFFERS, FORMAT
JSON)`. On the disposable loopback PostgreSQL database on 2026-12-02:

| Query               | Returned rows | PostgreSQL execution | Shared disk reads |
| ------------------- | ------------: | -------------------: | ----------------: |
| Browse first batch  |            64 |             0.387 ms |                 0 |
| Browse second batch |             2 |             0.127 ms |                 0 |
| History page        |            50 |             0.522 ms |                 0 |
| Diff pair           |             2 |             0.187 ms |                 0 |

The Search batch plans also returned 64 and 2 rows with zero shared disk reads;
the [runbook](PHASE_11_RESEARCH_LAB_OPERATIONS.md) records their plan shape.
These measurements establish query behavior on a small local corpus. They are
not production latency targets.

## Migration and rollback rehearsal

On 2026-12-02, a new disposable database received all 106 migrations through
`20261202100000_research_review_notifications`. A `pg_dump` snapshot was taken,
then `20261202110000_research_mention_notifications` applied successfully.
`pnpm db:check-drift` returned zero drift. The snapshot was restored into a
second disposable database; the mention migration record and table were absent,
and the preceding branch's schema passed the same drift check. Production
rollback remains a snapshot/forward-correction operation as described in the
[runbook](PHASE_11_RESEARCH_LAB_OPERATIONS.md); Prisma has no automatic down
migration.

## Remaining phase acceptance

The backend does not establish responsive behavior, accessibility, frontend
client parity or browser end-to-end flows. Those RL-7 checks require the
dedicated frontend integration and its own green quality gate. The phase should
not be marked complete from backend evidence alone.
