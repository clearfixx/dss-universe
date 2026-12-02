# Newsroom API readiness audit (2026-12-02)

Scope: backend readiness for the Newsroom v2 interface. Base audited: branch
`feature/app-shell-refinement` at `221987ce`. `origin/main` (`94683112`) does
not contain the Newsroom work from this branch, so findings below describe
this branch, not `main`.

## Summary

Most of the contract the new interface needs already exists. Three gaps were
fixed in this pass:

1. The scheduler that publishes due articles was disabled by default
   (`NEWS_SCHEDULER_INTERVAL_MS=0`). Scheduled publication never ran unless
   the variable was set. It is now set explicitly in `.env.example` and in the
   local `.env`. The schema default is unchanged, because the config spec pins
   the schema description by hash and that pin is a deliberate guard.
2. The editorial article exposed no list of actions for the viewer. The new
   `availableActions` field computes them from status, authorship and News
   rights, mirroring the server guards.
3. Submission for review was limited to the author. Editors with News rights
   may now submit any draft (see the previous commit).

Open decisions are listed at the end. None of them is a regression.

## Scheduled publication

| Requirement | Current behaviour |
| --- | --- |
| Publish after approval, no waiting | `publish` requires `APPROVED` and News publish rights. Authors cannot publish or schedule. |
| Scheduled date set by the author | Draft date (`scheduledFor`) is stored on create and save. The date becomes a schedule only through `scheduleNews` on an `APPROVED` article. |
| Approved article publishes at the time | `NewsSchedulerService` runs `publishDue` every `NEWS_SCHEDULER_INTERVAL_MS`. Now enabled by default in the environment files. |
| Unapproved article never publishes automatically | Only `SCHEDULED` rows are picked up. Scheduling needs `APPROVED`. |
| Approval after the time has passed | Article stays `APPROVED`; a publisher publishes it. This matches the recommended "publish after approval" behaviour. |
| Change or cancel a schedule | `cancelNewsSchedule` returns a `SCHEDULED` article to `APPROVED`. A new date needs `scheduleNews` again. Rescheduling a `SCHEDULED` article in place is not supported (open item 3). |
| Idempotent publication, races | `publishDue` calls `transition` with `expectedStatus` and `expectedVersion`. A second worker or a retry matches zero rows and does nothing. The in-process `running` flag only avoids overlap within one process. |
| Restart and unavailable service | Due rows stay `SCHEDULED` and are picked up on the next tick. No state is kept in memory. |
| Time zones | The server stores and returns UTC ISO timestamps. The interface converts to local time. |
| Input validation | `GraphQLISODateTime` on every date input. |

Known gap: the scheduler runs inside the API process, not in the worker app.
That is acceptable for one instance and is safe for several, because of the
optimistic transition. Moving it to the worker is a separate decision.

## Article types

`NewsPostType`: `STANDARD`, `TEXT`, `GALLERY`, `VIDEO`, `AUDIO`.

- `STANDARD` and `TEXT`: rich text; `STANDARD` expects a cover.
- `GALLERY`: `templateData.imageMediaIds`, at most five, at least three to submit.
- `VIDEO` and `AUDIO`: `templateData.sourceType` is `DSS_MEDIA` (with `mediaId`)
  or `EXTERNAL_URL` (with `url`, HTTPS only).

A category may restrict the types it accepts (`allowedPostTypes`). The
interface receives the full list of types from the schema; it does not decide
which types a user may create. Creating a type that a category rejects fails
on the server.

No new types were added. The type list is not duplicated outside the GraphQL
enum.

## Visibility

`NewsVisibility`: `PUBLIC`, `MEMBERS`.

- Delivery returns `MEMBERS` only to signed-in viewers (`news-delivery`
  repository).
- Attachments need public media (`MEDIA_PUBLIC_ATTACHMENT_READER`); the
  readiness rule requires every attachment to be `READY` and `PUBLIC`.
- Previews of cover, gallery and video for editors use signed URLs; editors
  with News rights may read media referenced by a News article.

Open decision 1 (cover). The cover uses the `content-image` policy, which is
`PRIVATE`. No public page shows the cover, so the article card and the page
show no image for an otherwise public article. A public cover policy is the
straightforward fix, with the same trade-off already accepted for video.

## Additional article fields

| Field | Status |
| --- | --- |
| `language` | Present; validated (`xx` or `xx-XX`). |
| Source | Text in `templateData.source` (200 characters max). Not a URL. Open decision 2. |
| `allowComments` | Present on draft create and save; default `true`. |
| Editorial status | `status` (7 values). |
| Version | `currentVersion`, `approvedVersion`. |
| Scheduled date | `scheduledFor`, `displayPublishedAt`. |
| Published date | `publishedAt`. |
| Actions for the viewer | `availableActions` (new). |

## Editorial states for the interface

Server states: `DRAFT`, `IN_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`,
`SCHEDULED`, `PUBLISHED`, `ARCHIVED`.

Mapping to the design states:

| Design state | Derived from |
| --- | --- |
| Draft | `DRAFT`, `CHANGES_REQUESTED` |
| In review | `IN_REVIEW` |
| Scheduled | `SCHEDULED` (date in `scheduledFor`) |
| Published | `PUBLISHED` (date in `displayPublishedAt`, else `publishedAt`) |
| Approved, not yet published | `APPROVED` |
| Archived | `ARCHIVED` |

No status was added to the database.

## Actions for the viewer (`availableActions`)

`availableActions` is a `[String!]!` field on `NewsEditorialArticle`. Values:

| Value | Shown when | Mutation |
| --- | --- | --- |
| `SAVE` | `DRAFT`/`CHANGES_REQUESTED`, author or News rights | `saveNewsDraft` |
| `SUBMIT` | same | `submitNewsForReview` |
| `REQUEST_CHANGES` | `IN_REVIEW`, News review | `requestNewsChanges` |
| `APPROVE` | `IN_REVIEW`, News review | `approveNews` |
| `PUBLISH` | `APPROVED`, News publish | `publishNews` |
| `SCHEDULE` | `APPROVED`, News publish | `scheduleNews` |
| `CANCEL_SCHEDULE` | `SCHEDULED`, News publish | `cancelNewsSchedule` |

The list is computed by `editorialActionsFor`
(`domain/rules/news-editorial-actions.rules.ts`, 14 tests). It mirrors the
guards in `NewsWorkflowService` and `NewsService.saveDraft`. The server still
checks every transition.

## Example operations

```graphql
query NewsroomItem($articleId: ID!) {
  newsEditorialArticle(articleId: $articleId) {
    id status currentVersion
    scheduledFor displayPublishedAt publishedAt
    allowComments language
    availableActions
  }
}

mutation Schedule($input: ScheduleNewsInput!) {
  scheduleNews(input: $input) {
    article { id status scheduledFor }
  }
}
```

## Contracts left unchanged

Queries: `editorialNews`, `newsEditorialArticle`, `newsCalendar`,
`newsCategories`, `newsSettings`. Mutations: `createNewsDraft`,
`saveNewsDraft`, `submitNewsForReview`, `requestNewsChanges`,
`approveNews`, `publishNews`, `scheduleNews`, `cancelNewsSchedule`,
`setNewsPin`, `removeNewsPin`. Enums: `NewsArticleStatus`, `NewsPostType`,
`NewsVisibility`, `NewsEditorialAction`.

## Migrations

None in this pass. `20261202110000_news_short_document` and
`20261202110000_news_category_management` are the only News migrations
involved in recent work; the second belongs to separate, uncommitted work.

## Open decisions

1. Cover visibility: a public cover policy for News (same trade-off as video
   and attachments), or publish-time promotion.
2. Source: keep free text, or add a URL field (needs a validated URL input).
3. Rescheduling: allow `scheduleNews` on `SCHEDULED` articles, or keep
   cancel-then-schedule.
4. Auto-publication after approval when the date has already passed: keep the
   manual publish, or publish automatically at approval time.
5. Move the scheduler to the worker app.

## Not verified

- Full CI and E2E were not run for this pass.
- The scheduler was not exercised against a running API with a due article.
- `availableActions` was not exercised through GraphQL in a browser.
