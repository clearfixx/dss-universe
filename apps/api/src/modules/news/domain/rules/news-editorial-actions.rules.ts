/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Domain
 * 📄 File: apps/api/src/modules/news/domain/rules/news-editorial-actions.rules.ts
 *
 * 🎯 Purpose:
 * Lists the editorial actions a viewer may run on a News article right now.
 *
 * ⚠️ Important:
 * Mirrors the guards in NewsWorkflowService and NewsService.saveDraft. The
 * server still enforces every transition; this list only tells the interface
 * which buttons to show.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const NEWS_EDITORIAL_ACTIONS = [
  'SAVE',
  'SUBMIT',
  'REQUEST_CHANGES',
  'APPROVE',
  'PUBLISH',
  'SCHEDULE',
  'CANCEL_SCHEDULE',
] as const;
export type NewsEditorialAction = (typeof NEWS_EDITORIAL_ACTIONS)[number];

export type NewsEditorialViewer = {
  /** The article's author. */
  isAuthor: boolean;
  /** Holds News.review or News.publish; may act on any draft. */
  canManageAny: boolean;
  canReview: boolean;
  canPublish: boolean;
};

export function editorialActionsFor(
  status: string,
  viewer: NewsEditorialViewer,
): NewsEditorialAction[] {
  switch (status) {
    case 'DRAFT':
    case 'CHANGES_REQUESTED':
      // Authors and editors may write; only they may hand the draft over.
      return viewer.isAuthor || viewer.canManageAny ? ['SAVE', 'SUBMIT'] : [];
    case 'IN_REVIEW':
      return viewer.canReview ? ['REQUEST_CHANGES', 'APPROVE'] : [];
    case 'APPROVED':
      return viewer.canPublish ? ['PUBLISH', 'SCHEDULE'] : [];
    case 'SCHEDULED':
      return viewer.canPublish ? ['CANCEL_SCHEDULE'] : [];
    default:
      return [];
  }
}
