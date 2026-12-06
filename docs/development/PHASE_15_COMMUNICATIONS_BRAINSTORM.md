# Phase 15 — Communications, Notifications and Email

Status: design proposal for owner and architecture review, 2026-12-06. The
request to move to Phase 15 starts this planning workstream. Four behavior
rules and the retention/deletion rules below were confirmed by the owner. This
document does not claim phase acceptance or authorize a production rollout.

## Goal and existing baseline

Deliver one-to-one private messages, a coherent member notification inbox,
preferences-aware delivery, and audited email delivery under the [canonical
roadmap](../roadmap/DSS_UNIVERSE_1.0_ROADMAP.md#phase-15--communications-notifications-and-email).
Realtime transport is optional; polling is an accepted fallback.

The repository already has notification preferences, a Forum mention inbox,
separate Research Lab subscription/review/mention inboxes, a mentions-only
`/notifications` page, an Outbox and Worker, SMTP jobs for Auth security mail,
and a local Mailpit configuration. These are integration surfaces, not a
completed Phase 15 inbox, message system or email delivery audit.

Forum emits events for notification delivery. Its Phase 13 plan defers delivery
to this phase. The minimum sanctions core exists as a separate Forum dependency;
Phase 14's full ban/appeal/security scope is not assumed complete here.
Phase 15 can be designed in parallel, but each runtime package must verify the
upstream contract it consumes on its accepted base before merging.

## Ownership and boundaries

| Owner                         | Responsibility                                                                                                                               | Boundary                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Communications                | Conversation membership, messages, read cursors, mute/block decision at send and read, message attachment references and abuse-report source | No direct access to another member's conversation                               |
| Notifications                 | Recipient selection, preferences, inbox projection, grouping, deduplication, read state, email fallback and digest policy                    | Producers emit stable facts; they do not write inbox rows or send optional mail |
| Email delivery infrastructure | Transport, retry, template rendering and delivery attempt audit                                                                              | Domain actions do not depend on SMTP success                                    |
| Source modules                | Canonical event and current visibility decision for their own content                                                                        | Notifications cannot infer permission from an old event payload                 |
| Media                         | Upload ownership, attachment access and lifecycle                                                                                            | A message reference does not turn a private file public                         |

The existing specialized inboxes need a migration and compatibility contract,
not an immediate table drop. A unified read model must preserve their read
state, retraction semantics and source-specific visibility checks. The existing
`myMentions` GraphQL operation remains supported until consumers are migrated.

## Proposed product contract

### Private messages

- One conversation has exactly two participants. The unordered participant
  pair is unique; reopening the same pair reuses its conversation.
- Either participant can send text, code blocks and Media references, subject
  to account status, block and read-only policy. Empty messages and arbitrary
  external file URLs are rejected.
- Only participants can list or read messages and attachment bytes. The owner
  of an attachment may not bypass conversation access by sharing a raw ID.
- Per-participant last-read cursor provides monotonic unread state. Mute
  suppresses ordinary delivery for that conversation without deleting history.
- A block stops new messages and notifications in both directions. Both
  participants retain access to their prior conversation unless it is deleted
  under the separately defined deletion policy.
- Sent messages cannot be edited. Messages have no automatic age-based
  deletion; they remain until deleted. Each participant may remove a
  conversation from their own list without erasing the other participant's
  copy. A new message may reopen the conversation without restoring that
  participant's deleted history. When neither participant retains a copy,
  unreferenced content may be purged after a legal-hold check. A separately
  authorized moderation or privacy action may also require erasure.
- Abuse reports reference a message by stable ID and enter the existing
  reports/moderation boundary. They do not copy private message text into a
  public report or general audit log.

### Notifications

- The inbox is recipient-owned and paginated by a stable `(occurredAt, id)`
  cursor. Unread counts and lists use the same visibility policy.
- Projection is idempotent by `(recipient, source event, notification kind)`.
  Source withdrawal or current loss of access retracts an item from both list
  and count. Replaying an event never makes it unread again.
- Grouping is a display/read-model rule with a documented time window and
  stable child identities. Grouping cannot merge recipients or hide a critical
  security notice. The owner confirmed a 24-hour window for the same
  recipient, source and category.
- Preferences are evaluated at projection/delivery time. Mandatory security
  mail bypasses optional categories. Direct messages, mentions, reputation,
  replies, subscriptions, publication/review and support map to the existing
  preference categories.
- Admin review, support and operational alerts require explicit recipient
  capabilities and source access checks. An administrator title alone does not
  imply access to private content.
- Polling serves initial UI delivery. Realtime may be added only with a
  Redis-backed fanout, reconnect and authorization design.

### Email

- Auth verification, reset and security mail retain mandatory semantics.
  Optional mail follows category, master switch and digest preferences.
- A durable job references a template/version and stable source IDs. Workers
  render localized content after checking current delivery policy. Email
  bodies and recipient addresses are excluded from ordinary logs.
- Attempt audit records job identity, outcome, provider response class and
  timestamps without storing secrets or full message bodies. Retry is bounded
  with backoff and a terminal failure state visible to operators.
- Attempt metadata is retained for 90 days. Terminal failed jobs are retained
  for 30 days, then purged through an auditable maintenance process.
- Optional email contains a sender/category and link, without private message
  text or a restricted document title.
- Enqueue and SMTP delivery are distinct states. A domain transaction commits
  its Outbox fact independently of SMTP availability.

## Proposed delivery order

Packages use separate branches and acceptance evidence. The first package is
contract and migration design; later packages need its accepted baseline.

1. **15-0 — Contracts and migration map.** Confirm product decisions; inventory
   producer events, audience checks, specialized inboxes, preferences and mail
   jobs; freeze GraphQL and database migration contracts.
2. **15-1 — Unified notification read model.** Durable projection, idempotency,
   retraction, pagination, read state and consistent count; adapt the existing
   mention and Research Lab feeds without losing read state.
3. **15-2 — Producer integrations.** Forum subscriptions/mentions and News
   discussion links, Research Lab, comments, reputation, publication/review,
   support and staff alerts as accepted source capabilities become available.
4. **15-3 — Communications backend.** Two-party conversations, message content,
   authorization, block/mute/read state, Media attachments and abuse reports.
5. **15-4 — Email platform.** Localized templates, durable optional delivery,
   retries, attempt audit, digest and fallback; reconcile existing Auth jobs.
6. **15-5 — Web and acceptance.** Inbox and preferences, conversation list and
   detail, compose/read/report flows, polling, accessibility and browser
   acceptance. Add realtime only if separately justified and accepted.

## Threat model and data lifecycle

Tests must cover guessed IDs, cross-participant reads, blocked/sanctioned users,
private Media URLs, a recipient losing source access, replay and out-of-order
events, duplicate delivery, stale counts, mail failure, account erasure, and
personal data in logs/queues. Retention, user deletion and legal purge must
have explicit behavior for both message rows and attachment references.
Source redaction must remove snippets from notifications and outgoing mail
that has not yet been sent. Already delivered mail cannot be revoked; templates
therefore include only the minimum private content accepted by the owner.

## Acceptance evidence

- Migrated database tests for authorization, participant uniqueness, cursor
  races, read-count consistency, idempotent replay and retraction.
- End-to-end guest/member/participant/blocked/read-only/staff matrix for
  messages, attachments, inbox and reports; no cross-user or hidden-source leak.
- Worker tests with Mailpit or equivalent for localized templates, preference
  changes, retries and delivery audit; domain actions survive SMTP failure.
- Browser flows for inbox, preferences, private messages, unread state and
  attachment access; accessibility and responsive layout checks.
- Full project quality gates and CI on each package; record inherited failures
  separately from new failures.

## Owner decisions

Confirmed by the owner after the draft:

1. A block prevents new contact and delivery, while prior history remains.
2. Sent messages cannot be edited.
3. Optional email does not include private content.
4. Grouping uses a 24-hour window; underlying entries retain their own
   read/retraction IDs.
5. Private messages remain until deleted, without automatic expiry by age.
6. Participant deletion removes only their own conversation view; the other
   participant's copy remains. Permanent erasure is a separately authorized
   moderation or privacy action.
7. Email attempt metadata is kept for 90 days; terminal failed jobs for 30.

The implementation contract must still specify account deletion and legal
purge behavior for message rows, Media references and delivery records.

The [mockup catalog](../design/MOCKUP_CATALOG.md) identifies a canonical
Communications component inventory and a supporting desktop composition.
They guide visual design within the roadmap's 1.0 scope; the behavior decisions
above still need acceptance before implementation fixes the backend contract.
