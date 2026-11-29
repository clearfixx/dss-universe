/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/forum-mentions.port.ts
 *
 * 🎯 Purpose:
 * Forum's consumer-owned port for mention notifications, bound in root
 * composition. Called inside Forum's own write transactions.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TransactionClient } from '@api/core/database';

export interface ForumMentions {
  /** The post now mentions exactly these members (before eligibility). */
  sync(
    transaction: TransactionClient,
    postId: string,
    actorId: string,
    memberIds: readonly string[],
  ): Promise<void>;
}

export const FORUM_MENTIONS = Symbol('FORUM_MENTIONS');
