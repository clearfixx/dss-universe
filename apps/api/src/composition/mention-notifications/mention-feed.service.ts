/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Mention Notifications Composition
 * 📄 File: apps/api/src/composition/mention-notifications/mention-feed.service.ts
 *
 * 🎯 Purpose:
 * A member's mention list as they may see it now.
 *
 * ⚠️ Important:
 * Visibility is read at request time: mentions in posts that were hidden or
 * moved out of the member's reach leave both the list and the unread count.
 * Only the newest MENTION_FEED_WINDOW entries are considered.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  MENTION_INBOX,
  type MentionInbox,
  type MentionInboxEntry,
} from '@api/modules/notifications';
import {
  FORUM_MEMBER_CARDS,
  FORUM_POST_LINKS,
  FORUM_SUBJECT_VISIBILITY,
  type ForumMemberCard,
  type ForumMemberCardReader,
  type ForumPostLinksReader,
  type ForumSubjectVisibility,
} from '@api/modules/forum';

export const MENTION_FEED_WINDOW = 200;
export const MENTION_PAGE_SIZE = 20;

export type MentionFeedItem = Readonly<{
  id: string;
  postId: string;
  topicId: string;
  topicTitle: string;
  postNumber: number;
  createdAt: Date;
  readAt: Date | null;
  actor: ForumMemberCard | null;
}>;

@Injectable()
export class MentionFeedService {
  constructor(
    @Inject(MENTION_INBOX) private readonly inbox: MentionInbox,
    @Inject(FORUM_SUBJECT_VISIBILITY)
    private readonly visibility: ForumSubjectVisibility,
    @Inject(FORUM_POST_LINKS) private readonly posts: ForumPostLinksReader,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  async page(viewerId: string, page: number) {
    const visible = await this.visible(viewerId);
    const totalPages = Math.max(
      1,
      Math.ceil(visible.length / MENTION_PAGE_SIZE),
    );
    const current = Math.min(totalPages, Math.max(1, Math.trunc(page) || 1));
    const rows = visible.slice(
      (current - 1) * MENTION_PAGE_SIZE,
      current * MENTION_PAGE_SIZE,
    );
    const [links, cards] = await Promise.all([
      this.posts.links(rows.map((row) => row.sourceId)),
      this.members.cards([...new Set(rows.map((row) => row.actorId))]),
    ]);
    const actors = new Map(cards.map((card) => [card.id, card]));
    return {
      items: rows.flatMap((row): MentionFeedItem[] => {
        const link = links.get(row.sourceId);
        return link
          ? [
              {
                id: row.id,
                postId: row.sourceId,
                topicId: link.topicId,
                topicTitle: link.topicTitle,
                postNumber: link.number,
                createdAt: row.createdAt,
                readAt: row.readAt,
                actor: actors.get(row.actorId) ?? null,
              },
            ]
          : [];
      }),
      total: visible.length,
      unread: visible.filter((row) => !row.readAt).length,
      page: current,
      totalPages,
    };
  }

  async unreadCount(viewerId: string): Promise<number> {
    return (await this.visible(viewerId)).filter((row) => !row.readAt).length;
  }

  async markRead(viewerId: string, id: string): Promise<number> {
    await this.inbox.markRead(viewerId, [id]);
    return this.unreadCount(viewerId);
  }

  async markAllRead(viewerId: string): Promise<number> {
    const visible = await this.visible(viewerId);
    await this.inbox.markRead(
      viewerId,
      visible.filter((row) => !row.readAt).map((row) => row.id),
    );
    return 0;
  }

  private async visible(viewerId: string): Promise<MentionInboxEntry[]> {
    const rows = (
      await this.inbox.latest(viewerId, MENTION_FEED_WINDOW)
    ).filter((row) => row.sourceType === 'ForumPost');
    if (rows.length === 0) return [];
    const allowed = await this.visibility.visibleSubjects(
      viewerId,
      rows.map((row) => ({
        subjectType: 'ForumPost' as const,
        subjectId: row.sourceId,
      })),
    );
    return rows.filter((row) => allowed.has('ForumPost:' + row.sourceId));
  }
}
