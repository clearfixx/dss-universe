# Notifications Module Passport 🔔

## Purpose

The Notifications module owns notification policy and, in Phase 15, delivery
orchestration for DSS Universe.

Phase 7 establishes the owner-controlled preferences boundary without
prematurely implementing notification inboxes, email transport or realtime
delivery.

Phase 9 adds the first producer integration: Comments emits durable
`notifications.mention.created.v1` and `notifications.mention.retracted.v1`
signals. Delivery remains deferred to a Notifications consumer so user
preferences, grouping and retry policy stay centralized.

## Current responsibility

- stable preferences before the first persisted update;
- configurable in-app categories;
- configurable email categories and master email switch;
- digest cadence;
- owner-only GraphQL query and mutation;
- immutable preference-change audit.

Mandatory security notifications are not configurable and must bypass these
preferences. This prevents account-security events from being accidentally
silenced.

## Architecture

```text
GraphQL Resolver
      ↓
NotificationPreferencesService
      ↓
NotificationPreferencesRepository
      ↓
Prisma + Audit
```

## Mention inbox

The first slice of the inbox (owner decision, 2026-11-28: mentions only).
Producers never touch the table: they report through `MENTION_INBOX_WRITER.sync`
inside their own transaction, which keeps the post and its notifications
atomic without a running consumer. The in-app `MENTIONS` preference is
applied there. Whether the reader may still see the source is decided at read
time by root composition, so an entry never reveals a hidden post. Forum
posts are the only producer so far.

Research Lab publication notifications use a separate inbox projected by the
Worker from canonical publication facts. A page sequence cursor makes replay
and out-of-order delivery idempotent. The event contains only stable IDs and
the page's subscription targets at publication time; subscribers added later
do not receive older facts. A withdrawal retracts active entries. The
`SUBSCRIPTIONS` in-app preference is checked when projecting. The GraphQL feed
uses Research Lab's current publication and audience decision before showing
an entry or counting it as unread.

Research Lab review decisions use a separate private author inbox. The Worker
projects canonical published, changes-requested and rejected events with an
event-time author ID; self-publication is skipped, replay is idempotent and
`PUBLISHING_REVIEW` controls in-app projection. The GraphQL feed and unread
count ask Research Lab for current page audience and revision authorship.
Notifications store no review reason, document body or audience snapshot.

Research Lab Wiki mention notifications are projected from event-time user IDs
in qualified publication facts. Mentions inside gated blocks are excluded by
the owner before the event is emitted. The Worker checks active accounts,
`MENTIONS` preference, self-mentions and current blocks. The separate GraphQL
feed exposes only entries whose page and publication fact remain visible to
the recipient; rollback, archive, tombstone and audience changes therefore
remove stale entries from both the list and unread count.

## Phase 15 unified read boundary

The unified inbox scans the four existing recipient tables with a stable
cross-source cursor. Root composition applies Forum and Research Lab current
visibility before listing, counting or marking a row read. Source writers and
their legacy GraphQL operations remain available during the migration; the
unified reader does not synthesize missing producer notifications.

## Remaining Phase 15 boundary

This module will later own:

- notification inbox and unread state;
- grouping and deduplication;
- mention and domain-event consumers;
- email fallback policy;
- queued delivery and delivery audit;
- realtime transport where justified.

Feature modules emit domain events. They must not send notification emails or
write notification inbox rows directly.

## Notes

Preferences decide how ordinary signals travel. Security warnings always reach
the astronaut.

🚀 Build. Share. Grow.
