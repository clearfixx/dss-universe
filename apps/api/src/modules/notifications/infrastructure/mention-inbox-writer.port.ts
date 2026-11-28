/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/infrastructure/mention-inbox-writer.port.ts
 *
 * 🎯 Purpose:
 * The write side, called inside a producer's own transaction. Only root
 * composition may use it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TransactionClient } from '@api/core/database';
import type { MentionSource } from '../contracts/mention-inbox.contract';

export interface MentionInboxWriter {
  /**
   * Makes the source mention exactly `recipientIds`. A member is notified
   * once per source: a mention removed by an edit is hidden, and comes back
   * with its old read state.
   */
  sync(
    transaction: TransactionClient,
    source: MentionSource & {
      actorId: string;
      recipientIds: readonly string[];
    },
  ): Promise<void>;
}

export const MENTION_INBOX_WRITER = Symbol('MENTION_INBOX_WRITER');
