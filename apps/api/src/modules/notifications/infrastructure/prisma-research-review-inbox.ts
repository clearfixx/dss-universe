import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type {
  ResearchReviewInbox,
  ResearchReviewInboxEntry,
} from '../contracts/research-review-inbox.contract';

@Injectable()
export class PrismaResearchReviewInbox implements ResearchReviewInbox {
  constructor(private readonly prisma: PrismaService) {}

  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchReviewInboxEntry[]> {
    return this.prisma.researchReviewNotification.findMany({
      where: { recipientId },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        pageId: true,
        revisionId: true,
        actorId: true,
        kind: true,
        occurredAt: true,
        readAt: true,
      },
    });
  }

  async markRead(recipientId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.researchReviewNotification.updateMany({
      where: { recipientId, id: { in: [...ids] }, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
