import { Inject, Injectable } from '@nestjs/common';
import {
  RESEARCH_REVIEW_INBOX,
  type ResearchReviewInbox,
  type ResearchReviewInboxEntry,
} from '@api/modules/notifications';
import {
  RESEARCH_REVIEW_VISIBILITY,
  type ResearchReviewVisibility,
} from '@api/modules/research-lab';

const WINDOW = 200;

@Injectable()
export class ResearchReviewFeedService {
  constructor(
    @Inject(RESEARCH_REVIEW_INBOX)
    private readonly inbox: ResearchReviewInbox,
    @Inject(RESEARCH_REVIEW_VISIBILITY)
    private readonly visibility: ResearchReviewVisibility,
  ) {}

  async page(viewerId: string, limit: number) {
    const visible = await this.visible(viewerId);
    return {
      items: visible.slice(
        0,
        Math.min(50, Math.max(1, Math.trunc(limit) || 20)),
      ),
      total: visible.length,
      unread: visible.filter((row) => !row.readAt).length,
    };
  }

  async unreadCount(viewerId: string): Promise<number> {
    return (await this.visible(viewerId)).filter((row) => !row.readAt).length;
  }

  async markRead(viewerId: string, id: string): Promise<number> {
    const visible = await this.visible(viewerId);
    if (visible.some((row) => row.id === id))
      await this.inbox.markRead(viewerId, [id]);
    return this.unreadCount(viewerId);
  }

  private async visible(viewerId: string): Promise<ResearchReviewInboxEntry[]> {
    const rows = await this.inbox.latest(viewerId, WINDOW);
    if (rows.length === 0) return [];
    const allowed = await this.visibility.visibleDecisions(
      viewerId,
      rows.map(({ pageId, revisionId }) => ({ pageId, revisionId })),
    );
    return rows.filter((row) => allowed.has(`${row.pageId}:${row.revisionId}`));
  }
}
