# Phase 15-3 — private communications backend

The Communications owner stores one unordered participant pair, immutable
message sequence, and separate read, mute, and deletion cursors for each
participant. Sending a new message makes a hidden conversation visible again;
the participant's older hidden messages and their attachments remain
inaccessible. Blocking prevents new contact while preserving existing history.

## Entry points and boundaries

- `privateConversations`, `privateMessages`, `sendPrivateMessage`,
  `hidePrivateConversation`, `markPrivateConversationRead`,
  `setPrivateConversationMuted`, and `reportPrivateMessage` are authenticated
  GraphQL operations. The file endpoint is
  `GET /communications/messages/:messageId/attachments/:mediaId`.
- Each send checks active participants, current mutual blocks, sender read-only
  sanctions, and Media attachment eligibility. The transaction records the
  message, Media references, and a content-free Outbox fact together.
- The Worker projects `notifications.private-message.sent.v1` into a recipient
  inbox row only when the recipient is active, unblocked, unmuted, subscribed to
  direct-message notifications, and has not hidden that sequence. The unified
  feed asks Communications for current visibility on every read. Notification
  and optional email payloads contain no message body.
- The `communications.reports.view` permission grants audited access to the
  content of a specific reported message. It does not grant general inbox
  access. `communications.messages.purge` permits an audited, reasoned removal
  of content and Media references. An open report blocks purge. The recipient
  cannot report a message hidden by their own deletion cursor.

## Verification

- Migrated PostgreSQL tests cover independent deletion and read cursors,
  concurrent pair creation, recipient isolation, block policy, report access,
  purge, Media ownership and reference retraction.
- Worker PostgreSQL tests cover direct-message recipient projection and replay.
- Unified feed unit tests cover current source visibility and unread counts.

The normal local `DATABASE_URL` at port 5433 may point to a different test
container. The helper in `tools/agent-helpers/phase15-communications/` reads the
configuration of the disposable `dss-claude-postgres-test` container, requires
the `dss_test` database and user, and runs either migrated API or Worker tests.
