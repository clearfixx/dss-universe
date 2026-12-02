import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type {
  ResearchMentionInbox,
  ResearchMentionInboxEntry,
} from '../contracts/research-mention-inbox.contract';

@Injectable()
export class PrismaResearchMentionInbox implements ResearchMentionInbox {
  constructor(private readonly prisma: PrismaService) {}

  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchMentionInboxEntry[]> {
    return this.prisma.researchMentionNotification.findMany({
      where: { recipientId },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        pageId: true,
        factId: true,
        sourceRevisionId: true,
        actorId: true,
        occurredAt: true,
        readAt: true,
      },
    });
  }

  async markRead(recipientId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.researchMentionNotification.updateMany({
      where: { recipientId, id: { in: [...ids] }, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
