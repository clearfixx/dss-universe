# Phase 15-5 — Web and acceptance

The web client reads the unified, visibility-filtered notification feed. The
header uses its unread count, and the inbox supports cursor pagination and
per-row or bulk read actions. Notification preferences separate in-app and
email categories, expose locale and digest cadence, and preserve mandatory
security mail outside these optional switches.

Private messages use the Communications owner API. The conversation list and
detail are authenticated, cursor-paged and resolve the other participant
through an owner-scoped query. The message form accepts text and READY Media
attachments. File downloads pass through the authenticated Communications
endpoint. Opening the latest message page marks visible messages read; an
active tab polls for updates. Each participant may mute or remove a
conversation independently and report a received message.

## Acceptance checks

- API schema generation, API and Web type checks, lint and focused component
  tests.
- Migrated Communications and Media tests from 15-3; Phase 15-4 Worker mail
  tests; full quality CI on this package.
- Browser guest redirects and narrow viewport checks. Member browser scenarios
  need the disposable authenticated fixture used by the full Web smoke suite.
- Manual deployment check: send between two accounts, attach and download a
  file as each participant, deny a third account, hide one participant's copy,
  verify read count, mute, report, and optional email preference changes.

The notification feed deliberately carries IDs and category labels, not private
message bodies or restricted document titles.
