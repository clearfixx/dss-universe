# Phase 15-1 — Unified notification inbox

Status: implementation package under review on `codex/phase15-unified-inbox`.
Base: merged Phase 15 plan, PR #355 / `7b522be5`. This package does not claim
the later producer, messaging, email or web delivery packages.

## Scope

- Add a Notifications-owned keyset scan port over the four existing recipient
  tables: Forum mentions, Research Lab mentions, reviews and subscriptions.
- Preserve all existing writers, source tables, per-kind GraphQL operations and
  stored `readAt` values. No migration or backfill is needed for these rows.
- Combine rows in root composition using the current Forum post and Research
  Lab publication/review visibility contracts. Hidden, retracted, archived or
  newly restricted sources leave the unified list and unread count.
- Page by `(occurredAt, kind, id)` in descending order, including ties across
  source tables. The cursor contains only ordering keys; the viewer ID comes
  from authenticated context. Scan continues beyond the former 200-row window.
- Add owner-only `myNotifications`, `myUnreadNotificationCount`,
  `markNotificationRead` and `markAllNotificationsRead` GraphQL operations and
  typed web operations. Existing mention APIs remain for current clients.

## Authorization and state

The data port restricts every query and update by `recipientId` and excludes
retracted rows. The composition filters each batch with the source owner's
current decision before display, unread counting or marking read. It never
copies a document body, review reason or audience snapshot into the new API.
Marking an unknown or hidden item is a no-op. The four existing projections
remain responsible for their own idempotency and withdrawal behavior.

## Verification

- Service unit tests: three pass, including >200 hidden rows before two visible
  rows, stable cursor paging, hidden-item read rejection and unread parity.
- Fully migrated isolated PostgreSQL E2E: cross-table timestamp and ID ties,
  retraction and recipient isolation, and read updates pass.
- App E2E: generated GraphQL schema and unauthenticated list/count/mutation
  rejection pass.
- API typecheck, changed-file ESLint, API build, GraphQL codegen and changed
  file formatting pass locally. Full project CI is required on the PR.

## Remaining integration work

Producer kinds deferred to 15-2 are not synthesized from current data. A
unified web route and notification grouping belong to 15-5. The unread count
intentionally scans all currently visible rows rather than trusting raw table
counts; representative large-recipient latency and query plans must be measured
before claiming production-scale performance. Realtime is optional under the
approved roadmap; this package uses polling-compatible GraphQL reads.
