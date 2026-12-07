# Research Lab backend operations

## Media processing stalls

An upload that remains `PROCESSING` has passed API intake but has not completed
the `media-processing` BullMQ job. Check that the API and `@dss/worker` use the
same `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`, and, for local storage,
`DSS_UPLOADS_DIR`. The worker must reach ClamAV at `CLAMAV_HOST:CLAMAV_PORT`.
The Compose file starts Redis and ClamAV but does not run the application worker.
Start `pnpm --filter @dss/worker dev` with the matching environment when running
the API and Web separately. Confirm the worker's Media completion log and the
`media.status` transition to `READY` before retesting the editor. A queued job
must not be marked `READY` manually: only the scanner and transformer can grant
that state. If the job failed, inspect its failure reason and use the authorized
Media retry operation after repairing the cause.

Research Lab owns publication, revision and audience state. Activity,
subscription notifications, review notifications and gamification are derived
consumers. A derived row never grants access: GraphQL rechecks current Research
Lab visibility. Use canonical Outbox IDs and page sequences when investigating
delivery; do not infer a missing recipient from today's revision or page state.

## Migration and rollback rehearsal

Run the normal CI migration and drift gates against a disposable database before
deploying a Research Lab schema change. For local tests the disposable endpoint
is `dss_test` on loopback port 15434; verify its identity before connecting.

```powershell
$env:DATABASE_URL = 'postgresql://dss_test:dss_test@127.0.0.1:15434/dss_test'
pnpm --filter @dss/api db:validate
pnpm --filter @dss/api db:deploy
pnpm db:check-drift
```

Prisma migrations have no automatic down operation. Rehearse rollback by
restoring a disposable pre-migration snapshot, then applying the preceding
application build. For a deployed failure, preserve canonical revisions,
Outbox, audit and inbox rows; use a forward correction migration or restore a
verified database snapshot with the matching application build. Never delete
publication facts to make a drift check pass.

## Page and event inspection

Use parameterized queries with `$1` as page ID, `$2` as event ID and `$3` as
correlation ID. Read payloads only
in an access controlled environment: review reasons and audience evidence may
be private. These probes expose IDs, state and counts only.

```sql
SELECT "id", "sequence", "action", "cause", "sourceRevisionId", "occurredAt"
FROM research_publication_facts WHERE "pageId" = $1
ORDER BY "sequence";

SELECT "id", "eventName", "status", "attempts", "occurredAt", "publishedAt"
FROM outbox_events
WHERE "producer" = 'dss.api.research-lab' AND "aggregateId" = $1
ORDER BY "createdAt", "id";

SELECT "id", "action", "actorType", "actorId", "targetType", "targetId",
       "result", "occurredAt"
FROM audit_records
WHERE ("targetType" = 'ResearchPage' AND "targetId" = $1)
   OR "correlationId" = $3
ORDER BY "occurredAt", "id";

SELECT "pageId", "sequence", "sourceEventId"
FROM activity_research_page_cursors WHERE "pageId" = $1;
SELECT "pageId", "sequence", "factId"
FROM research_subscription_notification_cursors WHERE "pageId" = $1;
SELECT "eventId", "consumerName", "attempts", "failedAt"
FROM dead_letter_events WHERE "resolvedAt" IS NULL AND "eventId" = $2;
```

Compare each projection cursor with the latest canonical publication fact for
the page. A cursor behind the fact sequence indicates delivery lag or a failed
job. An equal sequence with a different event ID indicates conflicting evidence
and needs investigation before retry. A cursor ahead of canonical facts is an
integrity incident; stop replay and preserve the database evidence.

## Queue recovery

The Outbox dispatcher claims `PENDING` rows with a fenced token, retries queue
errors, and returns stale `PROCESSING` rows through
`OutboxDispatcherService.recoverStaleProcessing`. The Worker keeps terminal
failures in BullMQ and `dead_letter_events`. Inspect the job and its canonical
Outbox row before using `QueueOperationsService.retryFailed(jobId)`. That
operation retries the failed BullMQ job and resolves its dead-letter row.
`processed_events` and each projection's unique keys/cursors protect replay;
do not remove those markers to force delivery. A page sequence cursor can skip
an older event after a newer event has arrived, so replay alone does not repair
arbitrary historical corruption. Record the event ID, consumer, failed reason,
cursor sequence and the result of the retry in the incident log.

## Review inbox repair

For a missing author decision, identify the exact canonical
`research-lab.revision.published.v1`, `changes_requested.v1` or `rejected.v1`
Outbox event. Run the ID scoped helper first without `--apply`. It prints no
review reason, document or credentials. Then run with `--apply` to invoke the
same idempotent Worker projector. Historical decisions without an event-time
`authorId`, self-publications, missing users and disabled `PUBLISHING_REVIEW`
preferences intentionally create no row. Current audience and revision
authorship are still checked at GraphQL read time.

```powershell
$env:DATABASE_URL = '<database URL from the local environment>'
apps/worker/node_modules/.bin/tsx tools/agent-helpers/research-lab/repair-review-notifications.mts --event-id <UUID>
apps/worker/node_modules/.bin/tsx tools/agent-helpers/research-lab/repair-review-notifications.mts --event-id <UUID> --apply
```

The disposable regression exercises dry-run, insertion and duplicate replay:

```powershell
$env:DATABASE_URL = 'postgresql://dss_test:dss_test@127.0.0.1:15434/dss_test'
apps/worker/node_modules/.bin/tsx tools/agent-helpers/research-lab/verify-review-repair.mts
```

## Acceptance evidence

Research Lab command, delivery, navigation and foundation E2E suites cover
authorization, immutable revision history, concurrent decisions, protected
Media references, Search snapshots, subscriptions, review decisions and
audience revocation. Worker PostgreSQL suites cover Activity, subscription and
review projection replay. The full quality workflow additionally checks
migrations, zero schema drift, lint, typecheck, unit coverage, API E2E, native
capability and build. The frontend verification UI and browser flows are owned
by their separate branch and require integration acceptance before the whole
Phase 11 can be declared complete.

On 2026-12-02, the full Research Lab delivery E2E suite passed 15/15 on the
disposable loopback PostgreSQL database with `DSS_RESEARCH_PLAN_OUTPUT=1`. Its
66-visible-page Search corpus returned exact category totals over three pages;
`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` observed 64 and 2 rows in the two
batch scans. Both plans used an in-memory sort and index lookup on page IDs;
the measured plans reported zero shared disk reads. These small local plans
establish query behavior, not a production latency target.
