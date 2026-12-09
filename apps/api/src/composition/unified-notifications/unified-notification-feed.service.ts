/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Unified Notifications Composition
 * 📄 File: apps/api/src/composition/unified-notifications/unified-notification-feed.service.ts
 *
 * 🎯 Purpose:
 * Combines recipient-owned inbox rows while asking each source owner whether
 * the recipient may still see the underlying content.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  COMMENT_MENTION_VISIBILITY,
  type CommentMentionVisibility,
} from '@api/modules/interactions';
import {
  REPUTATION_CHANGE_VISIBILITY,
  type ReputationChangeVisibility,
} from '@api/modules/reputation';
import {
  NEWS_EDITORIAL_VISIBILITY,
  type NewsEditorialVisibility,
} from '@api/modules/news';
import {
  NOTIFICATION_KINDS,
  UNIFIED_INBOX_SOURCE,
  type InboxCursor,
  type UnifiedInboxRow,
  type UnifiedInboxSource,
} from '@api/modules/notifications';
import {
  FORUM_NEWS_LINK_VISIBILITY,
  FORUM_SUBJECT_VISIBILITY,
  type ForumNewsLinkVisibility,
  type ForumSubjectVisibility,
} from '@api/modules/forum';
import {
  RESEARCH_ACTIVITY_VISIBILITY,
  RESEARCH_REVIEW_VISIBILITY,
  type ResearchActivityVisibility,
  type ResearchReviewVisibility,
} from '@api/modules/research-lab';
import {
  PRIVATE_MESSAGE_VISIBILITY,
  type PrivateMessageVisibility,
} from '@api/modules/communications';

const SCAN_SIZE = 100;
const MAX_PAGE_SIZE = 50;

function cursorOf(row: UnifiedInboxRow): InboxCursor {
  return { at: row.at, kind: row.kind, id: row.id };
}

function encodeCursor(row: UnifiedInboxRow): string {
  return Buffer.from(
    JSON.stringify([row.at.toISOString(), row.kind, row.id]),
  ).toString('base64url');
}

function decodeCursor(value: string | null): InboxCursor | null {
  if (!value) return null;
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value))
    throw new BadRequestException('Invalid notification cursor');
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 3 ||
      typeof parsed[0] !== 'string' ||
      typeof parsed[1] !== 'string' ||
      !NOTIFICATION_KINDS.some((kind) => kind === parsed[1]) ||
      typeof parsed[2] !== 'string' ||
      parsed[2].length === 0
    )
      throw new Error('Invalid cursor fields');
    const at = new Date(parsed[0]);
    if (!Number.isFinite(at.getTime()) || at.toISOString() !== parsed[0])
      throw new Error('Invalid cursor time');
    return { at, kind: parsed[1] as InboxCursor['kind'], id: parsed[2] };
  } catch {
    throw new BadRequestException('Invalid notification cursor');
  }
}

@Injectable()
export class UnifiedNotificationFeedService {
  constructor(
    @Inject(UNIFIED_INBOX_SOURCE)
    private readonly source: UnifiedInboxSource,
    @Inject(FORUM_SUBJECT_VISIBILITY)
    private readonly forumVisibility: ForumSubjectVisibility,
    @Inject(RESEARCH_ACTIVITY_VISIBILITY)
    private readonly researchVisibility: ResearchActivityVisibility,
    @Inject(RESEARCH_REVIEW_VISIBILITY)
    private readonly reviewVisibility: ResearchReviewVisibility,
    @Inject(COMMENT_MENTION_VISIBILITY)
    private readonly commentVisibility: CommentMentionVisibility,
    @Inject(REPUTATION_CHANGE_VISIBILITY)
    private readonly reputationVisibility: ReputationChangeVisibility,
    @Inject(NEWS_EDITORIAL_VISIBILITY)
    private readonly newsVisibility: NewsEditorialVisibility,
    @Inject(FORUM_NEWS_LINK_VISIBILITY)
    private readonly forumNewsVisibility: ForumNewsLinkVisibility,
    @Inject(PRIVATE_MESSAGE_VISIBILITY)
    private readonly privateMessageVisibility: PrivateMessageVisibility,
  ) {}

  async page(viewerId: string, after: string | null, requestedSize: number) {
    const size = Math.min(
      MAX_PAGE_SIZE,
      Math.max(
        1,
        Number.isFinite(requestedSize) ? Math.trunc(requestedSize) : 20,
      ),
    );
    let before = decodeCursor(after);
    const visible: UnifiedInboxRow[] = [];
    while (visible.length <= size) {
      const rows = await this.source.scan(viewerId, before, SCAN_SIZE);
      if (rows.length === 0) break;
      visible.push(...(await this.visible(viewerId, rows)));
      before = cursorOf(rows[rows.length - 1]);
      if (rows.length < SCAN_SIZE) break;
    }
    const items = visible.slice(0, size);
    return {
      items,
      nextCursor: visible.length > size ? encodeCursor(items[size - 1]) : null,
      unread: await this.unreadCount(viewerId),
    };
  }

  async unreadCount(viewerId: string): Promise<number> {
    let before: InboxCursor | null = null;
    let unread = 0;
    for (;;) {
      const rows = await this.source.scan(viewerId, before, SCAN_SIZE);
      if (rows.length === 0) return unread;
      unread += (await this.visible(viewerId, rows)).filter(
        (row) => !row.readAt,
      ).length;
      if (rows.length < SCAN_SIZE) return unread;
      before = cursorOf(rows[rows.length - 1]);
    }
  }

  async markRead(viewerId: string, kind: InboxCursor['kind'], id: string) {
    let before: InboxCursor | null = null;
    for (;;) {
      const rows = await this.source.scan(viewerId, before, SCAN_SIZE);
      if (rows.length === 0) break;
      const found = rows.find((row) => row.kind === kind && row.id === id);
      if (found) {
        if ((await this.visible(viewerId, [found])).length)
          await this.source.markRead(viewerId, kind, [id]);
        break;
      }
      if (rows.length < SCAN_SIZE) break;
      before = cursorOf(rows[rows.length - 1]);
    }
    return this.unreadCount(viewerId);
  }

  async markAllRead(viewerId: string): Promise<number> {
    let before: InboxCursor | null = null;
    for (;;) {
      const rows = await this.source.scan(viewerId, before, SCAN_SIZE);
      if (rows.length === 0) break;
      const visible = (await this.visible(viewerId, rows)).filter(
        (row) => !row.readAt,
      );
      for (const kind of NOTIFICATION_KINDS) {
        await this.source.markRead(
          viewerId,
          kind,
          visible.filter((row) => row.kind === kind).map((row) => row.id),
        );
      }
      if (rows.length < SCAN_SIZE) break;
      before = cursorOf(rows[rows.length - 1]);
    }
    return this.unreadCount(viewerId);
  }

  private async visible(
    viewerId: string,
    rows: readonly UnifiedInboxRow[],
  ): Promise<UnifiedInboxRow[]> {
    const forum = rows.filter(
      (row) =>
        row.kind === 'FORUM_MENTION' || row.kind === 'FORUM_SUBSCRIPTION',
    );
    const publication = rows.filter(
      (row) =>
        row.kind === 'RESEARCH_MENTION' || row.kind === 'RESEARCH_SUBSCRIPTION',
    );
    const review = rows.filter((row) => row.kind === 'RESEARCH_REVIEW');
    const comments = rows.filter((row) => row.kind === 'COMMENT_MENTION');
    const reputation = rows.filter((row) => row.kind === 'REPUTATION_CHANGE');
    const news = rows.filter((row) => row.kind === 'NEWS_EDITORIAL');
    const forumNews = rows.filter((row) => row.kind === 'FORUM_NEWS_LINK');
    const direct = rows.filter((row) => row.kind === 'DIRECT_MESSAGE');
    const [
      forumAllowed,
      publicationAllowed,
      reviewAllowed,
      commentAllowed,
      reputationAllowed,
      newsAllowed,
      forumNewsAllowed,
      directAllowed,
    ] = await Promise.all([
      forum.length
        ? this.forumVisibility.visibleSubjects(
            viewerId,
            forum.map((row) => ({
              subjectType: 'ForumPost' as const,
              subjectId: row.postId!,
            })),
          )
        : Promise.resolve(new Set<string>()),
      publication.length
        ? this.researchVisibility.visiblePublications(
            viewerId,
            publication.map((row) => ({
              pageId: row.pageId!,
              factId: row.factId!,
            })),
          )
        : Promise.resolve(new Set<string>()),
      review.length
        ? this.reviewVisibility.visibleDecisions(
            viewerId,
            review.map((row) => ({
              pageId: row.pageId!,
              revisionId: row.revisionId!,
            })),
          )
        : Promise.resolve(new Set<string>()),
      comments.length
        ? this.commentVisibility.visibleMentions(
            viewerId,
            comments.map((row) => row.factId!),
          )
        : Promise.resolve(new Set<string>()),
      reputation.length
        ? this.reputationVisibility.visibleEntries(
            viewerId,
            reputation.map((row) => row.reputationEntryId!),
          )
        : Promise.resolve(new Set<string>()),
      news.length
        ? this.newsVisibility.visibleDecisions(
            viewerId,
            news.map((row) => row.newsDecisionId!),
          )
        : Promise.resolve(new Set<string>()),
      forumNews.length
        ? this.forumNewsVisibility.visibleLinks(
            viewerId,
            forumNews.map((row) => ({
              topicId: row.forumTopicId!,
              articleId: row.newsArticleId!,
              linkedAt: row.sourceActivatedAt!,
            })),
          )
        : Promise.resolve(new Set<string>()),
      direct.length
        ? this.privateMessageVisibility.visibleMessages(
            viewerId,
            direct.map((row) => row.privateMessageId!),
          )
        : Promise.resolve(new Set<string>()),
    ]);
    return rows.filter((row) => {
      switch (row.kind) {
        case 'FORUM_MENTION':
        case 'FORUM_SUBSCRIPTION':
          return forumAllowed.has(`ForumPost:${row.postId}`);
        case 'RESEARCH_MENTION':
        case 'RESEARCH_SUBSCRIPTION':
          return publicationAllowed.has(`${row.pageId}:${row.factId}`);
        case 'RESEARCH_REVIEW':
          return reviewAllowed.has(`${row.pageId}:${row.revisionId}`);
        case 'COMMENT_MENTION':
          return commentAllowed.has(row.factId!);
        case 'REPUTATION_CHANGE':
          return reputationAllowed.has(row.reputationEntryId!);
        case 'NEWS_EDITORIAL':
          return newsAllowed.has(row.newsDecisionId!);
        case 'FORUM_NEWS_LINK':
          return forumNewsAllowed.has(
            `${row.newsArticleId}:${row.forumTopicId}:${row.sourceActivatedAt?.toISOString()}`,
          );
        case 'DIRECT_MESSAGE':
          return directAllowed.has(row.privateMessageId!);
      }
    });
  }
}
