import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type {
  ResearchSubscriptionInbox,
  ResearchSubscriptionInboxEntry,
} from '../contracts/research-subscription-inbox.contract';

@Injectable()
export class PrismaResearchSubscriptionInbox implements ResearchSubscriptionInbox {
  constructor(private readonly prisma: PrismaService) {}

  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchSubscriptionInboxEntry[]> {
    return this.prisma.researchSubscriptionNotification.findMany({
      where: { recipientId, retractedAt: null },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        pageId: true,
        factId: true,
        occurredAt: true,
        readAt: true,
      },
    });
  }

  async markRead(recipientId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.researchSubscriptionNotification.updateMany({
      where: {
        recipientId,
        id: { in: [...ids] },
        readAt: null,
        retractedAt: null,
      },
      data: { readAt: new Date() },
    });
  }
}
