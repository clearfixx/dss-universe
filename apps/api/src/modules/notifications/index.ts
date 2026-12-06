/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/index.ts
 *
 * 🎯 Purpose:
 * Public surface of the Notifications module.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export { MentionInboxModule } from './mention-inbox.module';
export { ResearchSubscriptionInboxModule } from './research-subscription-inbox.module';
export { ResearchReviewInboxModule } from './research-review-inbox.module';
export { ResearchMentionInboxModule } from './research-mention-inbox.module';
export { UnifiedInboxSourceModule } from './unified-inbox-source.module';
export {
  UNIFIED_INBOX_SOURCE,
  NOTIFICATION_KINDS,
  type InboxCursor,
  type NotificationKind,
  type UnifiedInboxRow,
  type UnifiedInboxSource,
} from './contracts/unified-inbox-source.contract';
export {
  RESEARCH_MENTION_INBOX,
  type ResearchMentionInbox,
  type ResearchMentionInboxEntry,
} from './contracts/research-mention-inbox.contract';
export {
  RESEARCH_REVIEW_INBOX,
  type ResearchReviewInbox,
  type ResearchReviewInboxEntry,
} from './contracts/research-review-inbox.contract';
export {
  RESEARCH_SUBSCRIPTION_INBOX,
  type ResearchSubscriptionInbox,
  type ResearchSubscriptionInboxEntry,
} from './contracts/research-subscription-inbox.contract';
export {
  MENTION_INBOX,
  type MentionInbox,
  type MentionInboxEntry,
  type MentionSource,
} from './contracts/mention-inbox.contract';
