# Research Lab module

Research Lab owns the single DSS Universe Wiki and long-form research product.
`Knowledge Forge` is a historical product alias; the technical `WIKI` Editor
profile and Guardian capability remain compatible identifiers.
Operational inspection, queue recovery and review inbox replay are documented
in [the Phase 11 runbook](../../../../../docs/development/PHASE_11_RESEARCH_LAB_OPERATIONS.md).

Research Lab exposes GraphQL operations for drafts, Guardian review, publication,
rollback, page delivery, revision history and comparison. A Guardian can archive
or restore a page through `changePageState`. The separate `ResearchLabModerate`
permission controls audience, interaction settings and tombstone removal; it is
not implied by Guardian. `ResearchLabOrganize` controls categories and curated
navigation. The seeded owner has moderation, while an admin has organization
without moderation. Tombstoned pages are inaccessible to all viewers under the
current owner model.

Guardians can configure each page's trusted edit groups through
`setResearchTrustedEditors`. Group keys control who can propose revisions on
that page. The audience policy still applies, and a Guardian reviews submissions.
An empty list reserves edits on the trusted page to Guardians.

Guardians can inspect the current mode and list with `researchEditPolicy` and switch modes with `setResearchEditProtection`. The list is preserved when a page is locked and applies again when its mode returns to `TRUSTED`.

Guardians use `researchReviewQueue` to list pending submissions and `researchPendingRevision` to read one. Both check the current page audience. Editor filters gated document blocks for the reviewer before delivery.

Authors can list their drafts through `researchOwnDrafts` and reopen a saved Wiki document through `researchOwnDraft`. The returned version is the expected version for the next save. Discard requires the current draft ID and version. Discarding the last never-submitted draft releases the page address. Once a revision has been submitted, the address and review history are retained.

Moderators with current read access to a published or archived page can inspect its audience using `researchPageAudience` and change it using `setResearchPageAudience`. The private audit record captures both audiences, including group keys.

Editor validates Wiki documents and projects content for the viewer. IAM supplies
group and Guardian evidence. Research Lab supplies page access decisions to
Interactions and published results to shared Search. Each search reads published
pages in a single PostgreSQL snapshot so concurrent publication preserves
consistent results, totals and category counts within the request.

Curated navigation is a tree of references to one category, manual, collection,
or page per node. Organizers create, move and remove nodes; moves compare the
expected parent and position and reject cycles. Removal checks the same expected
parent and position. Positions sort ascending with
node ID as a stable tie-breaker. Removing a node requires its children to be
moved or removed first. `researchNavigation(language)` filters page targets by
the current viewer's audience and published active state, filters containers by
their visible active pages, and omits descendants of hidden targets. Navigation
does not grant access to the referenced content or change its ownership.

Publication, replacement, rollback, archive, restore and tombstone append
immutable, page-sequenced qualification facts in the same transaction as the
page change and canonical Outbox event. Rollback retains the original source
revision identity. Migration baseline facts anchor existing published pages
without emitting retroactive reward events. Activity projects these facts and
asks Research Lab to confirm both the latest fact and current audience at read
time. The first accepted `PUBLISHED` fact for a source revision qualifies its
author for the configured Points and Achievements rules. Its first withdrawal
retires those effects. Restore and rollback emit `requalify.v1` so Activity and
subscriptions can update without earning a second reward for the same source
revision. A new accepted source revision starts a separate reward cycle.

Members manage Research Lab notification subscriptions with
`subscribeResearchTarget`, `unsubscribeResearchTarget`,
`researchTargetSubscribed`, and `researchSubscriptions`. Targets are pages,
categories, manuals, collections, technologies, or authors. Subscribe validates
the current target and audience; unsubscribe remains possible after the target
becomes hidden. The list contains only the member's target IDs and types.
Subscriptions never grant page access. Notification consumers must check the
current page audience when delivering a notification.
Qualification events snapshot category, manual, collection and technology IDs
for deterministic notification projection after delayed Outbox delivery.
The Notifications owner stores a private subscription inbox; its GraphQL read
checks current Research Lab visibility before returning entries or unread counts.
Published, changes-requested and rejected revision events also carry the
submission author ID. The Worker projects these ID-only decisions into a
Notifications-owned author inbox. `myResearchReviewNotifications`,
`myUnreadResearchReviewCount` and `markResearchReviewNotificationRead` check
the current page audience and revision author before returning or counting an
entry. Historical events without an author ID do not create retroactive alerts.
Guardians continue to discover pending submissions through
`researchReviewQueue`; the author inbox contains only completed decisions.
Qualification facts snapshot user IDs from visible, ungated Wiki mention nodes.
The Worker creates a private Notifications-owned inbox for active recipients
who permit mentions and have no block with the source author. Historical facts
without a mention snapshot do not notify retroactively. The GraphQL mention
feed checks the current page audience and latest publication fact before
showing an entry or counting it as unread.

🧭 A Wiki without history is just a text box with excellent confidence.
