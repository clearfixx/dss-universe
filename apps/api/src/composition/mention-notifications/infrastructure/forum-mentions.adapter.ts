/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Mention Notifications Composition
 * 📄 File: apps/api/src/composition/mention-notifications/infrastructure/forum-mentions.adapter.ts
 *
 * 🎯 Purpose:
 * Binds FORUM_MENTIONS: only active accounts without a block between them
 * and the author reach the mention inbox.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import type { TransactionClient } from '@api/core/database';
import {
  AUTH_ACCOUNT_EVIDENCE,
  type AuthAccountEvidenceReader,
} from '@api/modules/auth';
import {
  USER_BLOCK_DECISIONS,
  type UserBlockDecisionReader,
} from '@api/modules/users';
import {
  MENTION_INBOX_WRITER,
  type MentionInboxWriter,
} from '@api/modules/notifications/infrastructure';
import type { ForumMentions } from '@api/modules/forum/infrastructure';

@Injectable()
export class ForumMentionsAdapter implements ForumMentions {
  constructor(
    @Inject(AUTH_ACCOUNT_EVIDENCE)
    private readonly accounts: AuthAccountEvidenceReader,
    @Inject(USER_BLOCK_DECISIONS)
    private readonly blocks: UserBlockDecisionReader,
    @Inject(MENTION_INBOX_WRITER)
    private readonly inbox: MentionInboxWriter,
  ) {}

  async sync(
    transaction: TransactionClient,
    postId: string,
    actorId: string,
    memberIds: readonly string[],
  ): Promise<void> {
    const eligible = await Promise.all(
      memberIds.map(async (id) => {
        if (id === actorId) return null;
        const account = await this.accounts.find(id);
        if (!account?.active) return null;
        return (await this.blocks.isBlocked(actorId, id)) ? null : id;
      }),
    );
    await this.inbox.sync(transaction, {
      sourceType: 'ForumPost',
      sourceId: postId,
      actorId,
      recipientIds: eligible.filter((id): id is string => id !== null),
    });
  }
}
