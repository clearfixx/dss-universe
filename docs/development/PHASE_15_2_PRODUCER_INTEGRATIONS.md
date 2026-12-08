# Phase 15-2 — Producer integrations

Phase 15-1 supplies the recipient inbox and existing Forum/Research Lab rows. This
package adds new source facts to the same owner-only feed without copying body text.

| Source                     | Event and event-time recipients                                                                                            | Current visibility and retraction                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Forum reply subscriptions  | `notifications.forum.post.v1`; paged topic subscribers in the reply transaction                                            | Forum post visibility, block and `SUBSCRIPTIONS` policy                                  |
| Shared comment mentions    | Existing created/retracted events with activation generation                                                               | Current mention, comment and interaction target; retracts the exact generation           |
| Direct reputation          | Existing direct/reversed ledger facts                                                                                      | Original entry without reversal; `REPUTATION` policy                                     |
| News editorial             | `notifications.news.editorial-status.v1`; author or paged review/publish permission snapshot in the transition transaction | Current author or reviewer permission; `PUBLISHING_REVIEW` policy                        |
| Forum–News discussion link | `notifications.forum.news-discussion-linked.v1`; article author and assigned/global moderators in the link transaction     | Current link, published article and visible Forum topic; unlink/relink retracts old rows |

The new `domain_notifications` projection uses `(recipientId, eventId, kind)`
idempotency. Replays do not reset `readAt`; recipient status, preferences and mutual
blocks are checked before insertion. Read-time access filters list, count and read
actions consistently. Existing pre-15-2 News and comment events lack stable
decision/activation IDs, so the new projector skips their legacy shape rather than
guessing recipients from today's state.

Research Lab publication, mentions, subscriptions and review continue through
their existing projectors and the Phase 15-1 adapter. Support and staff alert
producers are not created here because their source capability contracts are not
yet accepted. They require a separate event and recipient decision before delivery.

Acceptance evidence: disposable PostgreSQL Worker projection tests, migrated API
inbox/Forum/News tests, API and Worker type checks, lint, and the repository CI gate.
