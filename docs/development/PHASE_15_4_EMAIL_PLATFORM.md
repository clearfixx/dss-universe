# Phase 15-4 — optional email delivery

The existing verification, password reset and security alert workers remain
separate from optional notifications. Configure `OPTIONAL_EMAIL_WEB_URL` in the
Worker environment alongside SMTP to enable the optional queue; it must be an
HTTPS site origin in production. The link opens `/notifications`. Omitting the
setting disables optional enqueue and delivery, without disabling Auth mail.

The Worker creates a durable delivery for each projected direct message or
direct reputation change. The BullMQ job contains IDs, category, template
version, locale and idempotency key; it contains no address or body. At delivery
time the Worker reads the current verified address, email switch and categories,
source state, participant visibility and mutual block. A hidden or purged message,
muted conversation or reversed reputation entry is skipped. The email contains
only a localized category, count and inbox link. It never contains message text
or a restricted source title.

`OFF` digest cadence sends as soon as the queue is available; `DAILY` and
`WEEKLY` defer to the next UTC day or Monday and group up to 100 due entries
per recipient and category. SMTP retries use bounded exponential backoff and
record sanitized attempt states. Audit attempts remain for 90 days. Terminal
failed BullMQ jobs and delivery rows are removed after 30 days. Sent and skipped
delivery rows are removed after 90 days from their terminal transition. A daily
maintenance pass records aggregate deletion counts or a generic failure class.
It runs even when optional SMTP is temporarily disabled.

Current source owners with a delivery-time eligibility adapter are Communications
and direct Reputation. Other inbox kinds remain in-app until their source owner
exposes a current authorization decision suitable for optional email. This
prevents an old event from disclosing a newly restricted source in outgoing mail.

Verification: migrated API preference tests, PostgreSQL Worker tests for replay,
current policy, grouping, locale, SMTP failure and retention, Prisma schema
validation, and repository CI. SMTP acceptance can use Mailpit with the normal
Worker deployment configuration.
