# Phase 15-0 — Contract and migration map

Status: scope and package order approved by the owner on 2026-12-06;
runtime architecture review remains package-specific. CI evidence is tracked
in PR #355. Based on the confirmed product rules in [Phase 15
brainstorm](PHASE_15_COMMUNICATIONS_BRAINSTORM.md). No database migration or
runtime implementation is included in this package.

## Baseline inventory

| Surface                    | Present implementation                                                                                                 | Phase 15 change                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Preferences                | `UserNotificationPreferences` stores in-app categories, email switch/categories and digest cadence; owner-only GraphQL | Keep as policy source; add explicit delivery-time evaluation                         |
| Forum mentions             | `MentionNotification`, transactional writer and `myMentions` read API                                                  | Preserve atomicity, existing IDs and read timestamps while adding unified list/count |
| Research Lab subscriptions | `ResearchSubscriptionNotification`, Worker projector and recipient feed                                                | Preserve page-sequence replay and withdrawal behavior; adapter into unified list     |
| Research Lab reviews       | `ResearchReviewNotification`, Worker projector and private author feed                                                 | Preserve author decision and source-visibility checks; adapter into unified list     |
| Research Lab mentions      | `ResearchMentionNotification`, Worker projector and recipient feed                                                     | Preserve audience/block checks; adapter into unified list                            |
| Web                        | `/notifications` currently displays Forum mentions                                                                     | Evolve to all permitted kinds without breaking the mention operation                 |
| Email                      | BullMQ workers and SMTP for verification, reset and security alerts; Mailpit in Compose                                | Add optional delivery, localized templates, bounded retry and attempt audit          |
| Outbox                     | Source facts dispatched to integration worker                                                                          | Project recipient rows idempotently; do not couple domain writes to SMTP             |
| Direct messages            | No conversation or message aggregate found                                                                             | New Communications owner module and Media access contract                            |

These are source observations on merged `main` at `5208f46b`. The Phase 13
Forum branches can advance independently; recheck event names and contracts on
the accepted base of each implementation package.

### Known producer facts and recipient decisions

| Source                                        | Existing fact or write path                                                                                                                     | Recipient/visibility contract                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Forum post mentions                           | `MENTION_INBOX_WRITER.sync` runs in the producer transaction; no Worker replay is needed for this row                                           | `MENTIONS` preference at write time; Forum's current post visibility at read time                   |
| Shared Comments mentions                      | `notifications.mention.created.v1` and `notifications.mention.retracted.v1` Outbox facts with mention, comment, target, actor and recipient IDs | Consumer and current target visibility adapter still needed                                         |
| Research Lab subscriptions                    | `research-lab.publication.qualify.v1`, `.requalify.v1`, `.withdraw.v1`; event carries page sequence and subscription targets                    | Worker cursor prevents replay/out-of-order drift; current page audience at read time                |
| Research Lab review                           | `research-lab.revision.published.v1`, `.changes_requested.v1`, `.rejected.v1`; event-time revision author ID                                    | `PUBLISHING_REVIEW` preference; current page and revision-author decision at read time              |
| Research Lab mentions                         | Publication qualify/requalify facts with event-time `mentionedUserIds`                                                                          | Active recipient, `MENTIONS`, block checks at projection; current page/fact visibility at read time |
| Forum subscriptions and News discussion links | Forum integration owns subscriptions and links, but there is no accepted Phase 15 delivery consumer here                                        | Freeze exact notification-triggering events and category/visibility policy before 15-2              |

No consumer should reconstruct historical recipients from today's membership or
page content. A withdrawal/retraction must be reflected in the unified count
even when the source projector has already recorded an unread row.

## Migration contract for a unified inbox

1. Keep the four existing source tables and their writers intact at first.
   A unified reader adapts their entries into one cursor-ordered feed, using
   `(occurredAt, kind, sourceId)` as a stable ordering key. The adapter must
   call the same current source visibility decisions used by each feed.
2. Read actions use the underlying source row and recipient ID. The unified
   count must query the same filtered set as the list, not sum raw table counts
   that may include retracted or newly inaccessible content.
3. For new producer kinds, add a Notifications-owned recipient projection with
   unique `(recipientId, eventId, kind)` and retraction state. Commit the source
   Outbox fact with the source transaction; process recipient rows at least once
   with idempotent upsert and a stable cursor. Never reset `readAt` on replay.
4. Add new GraphQL list/count/read operations and switch the web page after
   the adapters are verified. Keep `myMentions` until every client has moved.
5. A later storage consolidation needs a migration of IDs, read state and
   retractions with before/after parity checks. Dropping source tables is not
   part of the first implementation package.

An entry has a typed source reference and only minimal display metadata. It
does not cache private body text, moderation reason or access group lists.
Pagination and count re-evaluate current source permission. A source event
being valid at projection time never guarantees continued visibility.

## Communications contract

- Persist an unordered unique participant pair and per-participant settings:
  deletion cursor, last-read cursor and mute state. A new message can make a
  participant's removed conversation visible again, but messages at or before
  that participant's deletion cursor never reappear in their view or unread
  count.
- A message has immutable content, sender, creation time and optional Media
  references. The sender cannot change or erase the other participant's copy.
- The send operation checks participant status, current block policy, central
  read-only policy and attachment ownership/readability in one application
  boundary. The read and download operations independently check current
  conversation membership and any applicable privacy purge state.
- Report creation references a message ID through a narrow moderation contract.
  Staff access to message content requires a specific audited capability;
  reports do not grant general inbox access.
- A privacy/moderation purge is separate from per-participant removal, requires
  authority and reason, and coordinates message attachment lifecycle with Media.
- When both participants have removed every message in the conversation, a
  retention worker may purge the unreferenced content and attachments. The
  worker must recheck current cursors and any legal hold before deleting;
  a new message starts a fresh visible history for both participants.

## Email contract

- Mandatory Auth security jobs remain available when optional categories are
  disabled. Existing verification/reset/security behavior must pass unchanged.
- Optional jobs carry template key/version, locale, recipient ID, source IDs
  and an idempotency key. Resolve current email address, preference and source
  access before rendering/sending. Do not place body or address in queue logs.
- Attempt audit records template, category, delivery state, attempt number,
  timestamps and sanitized error class. Delete attempt metadata after 90 days
  and terminal failed jobs after 30 days. A maintenance job records aggregate
  deletion counts and failures without logging recipient data.
- Keep the domain Outbox separate from the email queue. SMTP failure may retry
  or terminate its delivery record; it cannot roll back a published article,
  Forum post, message or moderation decision.

## Package acceptance

The 15-0 contract is ready for implementation review when:

- owners of Forum, Research Lab, Media, Moderation, Auth and Notifications
  confirm the narrow cross-module interfaces;
- the accepted base has a producer event and visibility matrix with exact
  event names and payload versions;
- schema changes specify unique constraints, retention indexes and migration
  parity checks before code is written;
- GraphQL operations specify owner-only authorization and a transition for
  existing clients;
- review resolves private message Media purpose and report access without
  granting general staff read access.

Runtime packages 15-1 through 15-5 follow this contract only after the
accepted baseline and architecture review are recorded.
