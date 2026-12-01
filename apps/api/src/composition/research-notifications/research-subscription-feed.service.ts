import { Inject, Injectable } from '@nestjs/common';
import {
  RESEARCH_SUBSCRIPTION_INBOX,
  type ResearchSubscriptionInbox,
  type ResearchSubscriptionInboxEntry,
} from '@api/modules/notifications';
import {
  RESEARCH_ACTIVITY_VISIBILITY,
  type ResearchActivityVisibility,
} from '@api/modules/research-lab';

const WINDOW = 200;

@Injectable()
export class ResearchSubscriptionFeedService {
  constructor(
    @Inject(RESEARCH_SUBSCRIPTION_INBOX)
    private readonly inbox: ResearchSubscriptionInbox,
    @Inject(RESEARCH_ACTIVITY_VISIBILITY)
    private readonly visibility: ResearchActivityVisibility,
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

  private async visible(
    viewerId: string,
  ): Promise<ResearchSubscriptionInboxEntry[]> {
    const rows = await this.inbox.latest(viewerId, WINDOW);
    if (rows.length === 0) return [];
    const allowed = await this.visibility.visiblePublications(
      viewerId,
      rows.map(({ pageId, factId }) => ({ pageId, factId })),
    );
    return rows.filter((row) => allowed.has(`${row.pageId}:${row.factId}`));
  }
}
