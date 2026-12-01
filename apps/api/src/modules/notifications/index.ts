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
