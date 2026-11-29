/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/infrastructure/prisma-mention-inbox.ts
 *
 * 🎯 Purpose:
 * Persists the mention inbox and honours the in-app MENTIONS preference.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService, type TransactionClient } from '@api/core/database';
import type {
  MentionInbox,
  MentionInboxEntry,
  MentionSource,
} from '../contracts/mention-inbox.contract';
import type { MentionInboxWriter } from './mention-inbox-writer.port';

@Injectable()
export class PrismaMentionInbox implements MentionInbox, MentionInboxWriter {
  constructor(private readonly prisma: PrismaService) {}

  async sync(
    tx: TransactionClient,
    input: MentionSource & {
      actorId: string;
      recipientIds: readonly string[];
    },
  ): Promise<void> {
    const source = {
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    };
    const wanted = [...new Set(input.recipientIds)].filter(
      (id) => id !== input.actorId,
    );
    await tx.mentionNotification.updateMany({
      where: { ...source, retractedAt: null, recipientId: { notIn: wanted } },
      data: { retractedAt: new Date() },
    });
    if (wanted.length === 0) return;
    await tx.mentionNotification.updateMany({
      where: { ...source, recipientId: { in: wanted } },
      data: { retractedAt: null },
    });
    // No preference row means the defaults, which include mentions.
    const optedOut = await tx.userNotificationPreferences.findMany({
      where: {
        userId: { in: wanted },
        NOT: { inAppCategories: { has: 'MENTIONS' } },
      },
      select: { userId: true },
    });
    const muted = new Set(optedOut.map(({ userId }) => userId));
    await tx.mentionNotification.createMany({
      data: wanted
        .filter((id) => !muted.has(id))
        .map((recipientId) => ({
          ...source,
          recipientId,
          actorId: input.actorId,
        })),
      skipDuplicates: true,
    });
  }

  latest(recipientId: string, limit: number): Promise<MentionInboxEntry[]> {
    return this.prisma.mentionNotification.findMany({
      where: { recipientId, retractedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        actorId: true,
        sourceType: true,
        sourceId: true,
        createdAt: true,
        readAt: true,
      },
    });
  }

  async markRead(recipientId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.mentionNotification.updateMany({
      where: { recipientId, id: { in: [...ids] }, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
