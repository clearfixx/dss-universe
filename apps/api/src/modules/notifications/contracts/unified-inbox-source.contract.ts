/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/contracts/unified-inbox-source.contract.ts
 *
 * 🎯 Purpose:
 * Pages existing recipient inbox rows without exposing their persistence to
 * composition. Source owners still decide whether each row is visible.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export const NOTIFICATION_KINDS = [
  'RESEARCH_SUBSCRIPTION',
  'RESEARCH_REVIEW',
  'RESEARCH_MENTION',
  'FORUM_MENTION',
  'FORUM_SUBSCRIPTION',
  'COMMENT_MENTION',
  'REPUTATION_CHANGE',
  'NEWS_EDITORIAL',
  'FORUM_NEWS_LINK',
  'DIRECT_MESSAGE',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type InboxCursor = Readonly<{
  at: Date;
  kind: NotificationKind;
  id: string;
}>;

export type UnifiedInboxRow = Readonly<{
  id: string;
  kind: NotificationKind;
  at: Date;
  readAt: Date | null;
  postId: string | null;
  commentId?: string | null;
  interactionTargetId?: string | null;
  reputationEntryId?: string | null;
  newsArticleId?: string | null;
  newsDecisionId?: string | null;
  forumTopicId?: string | null;
  privateMessageId?: string | null;
  privateConversationId?: string | null;
  sourceActivatedAt?: Date | null;
  pageId: string | null;
  factId: string | null;
  revisionId: string | null;
  actorId: string | null;
  reviewKind: string | null;
}>;

export interface UnifiedInboxSource {
  scan(
    recipientId: string,
    before: InboxCursor | null,
    limit: number,
  ): Promise<UnifiedInboxRow[]>;
  markRead(
    recipientId: string,
    kind: NotificationKind,
    ids: readonly string[],
  ): Promise<void>;
}

export const UNIFIED_INBOX_SOURCE = Symbol('UNIFIED_INBOX_SOURCE');
