/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/contracts/mention-inbox.contract.ts
 *
 * 🎯 Purpose:
 * One member's mention inbox, for readers.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type MentionSource = Readonly<{ sourceType: string; sourceId: string }>;

export type MentionInboxEntry = Readonly<{
  id: string;
  actorId: string;
  sourceType: string;
  sourceId: string;
  createdAt: Date;
  readAt: Date | null;
}>;

export interface MentionInbox {
  /** Newest first, without hidden mentions. */
  latest(recipientId: string, limit: number): Promise<MentionInboxEntry[]>;
  /** Marks the member's own entries; other IDs are ignored. */
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const MENTION_INBOX = Symbol('MENTION_INBOX');
