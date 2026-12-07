/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Unified Notifications Tests
 * 📄 File: apps/api/src/composition/unified-notifications/unified-notification-feed.service.spec.ts
 *
 * 🎯 Purpose:
 * Verifies that source visibility, keyset paging and read actions agree even
 * when more than 200 hidden rows precede a visible notification.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumSubjectVisibility } from '@api/modules/forum';
import type { ForumNewsLinkVisibility } from '@api/modules/forum';
import type { CommentMentionVisibility } from '@api/modules/interactions';
import type { ReputationChangeVisibility } from '@api/modules/reputation';
import type { NewsEditorialVisibility } from '@api/modules/news';
import type { PrivateMessageVisibility } from '@api/modules/communications';
import type {
  InboxCursor,
  UnifiedInboxRow,
  UnifiedInboxSource,
} from '@api/modules/notifications';
import type {
  ResearchActivityVisibility,
  ResearchReviewVisibility,
} from '@api/modules/research-lab';
import { UnifiedNotificationFeedService } from './unified-notification-feed.service';

const at = (index: number) => new Date(1_800_000_000_000 + index * 1000);

function row(
  id: string,
  index: number,
  kind: UnifiedInboxRow['kind'],
): UnifiedInboxRow {
  return {
    id,
    kind,
    at: at(index),
    readAt: null,
    postId:
      kind === 'FORUM_MENTION' || kind === 'FORUM_SUBSCRIPTION' ? id : null,
    pageId:
      kind === 'FORUM_MENTION' || kind === 'FORUM_SUBSCRIPTION' ? null : id,
    factId:
      kind === 'RESEARCH_MENTION' || kind === 'RESEARCH_SUBSCRIPTION'
        ? `fact-${id}`
        : kind === 'COMMENT_MENTION'
          ? id
          : null,
    revisionId: kind === 'RESEARCH_REVIEW' ? `revision-${id}` : null,
    actorId: null,
    reviewKind: null,
    privateMessageId: kind === 'DIRECT_MESSAGE' ? id : null,
    privateConversationId: null,
  };
}

function setup(initial: UnifiedInboxRow[]) {
  let rows = [...initial].sort((a, b) => b.at.getTime() - a.at.getTime());
  const markRead = jest.fn<
    ReturnType<UnifiedInboxSource['markRead']>,
    Parameters<UnifiedInboxSource['markRead']>
  >((_recipientId, kind, ids) => {
    rows = rows.map((item) =>
      item.kind === kind && ids.includes(item.id)
        ? { ...item, readAt: at(300) }
        : item,
    );
    return Promise.resolve();
  });
  const source: UnifiedInboxSource = {
    scan: jest.fn((_recipientId, before: InboxCursor | null, limit) =>
      Promise.resolve(
        rows
          .filter(
            (item) =>
              !before ||
              item.at < before.at ||
              (item.at.getTime() === before.at.getTime() &&
                (item.kind < before.kind ||
                  (item.kind === before.kind && item.id < before.id))),
          )
          .slice(0, limit),
      ),
    ),
    markRead,
  };
  const forumVisibility: ForumSubjectVisibility = {
    visibleSubjects: jest.fn((_viewerId, refs) =>
      Promise.resolve(
        new Set(
          refs
            .filter((ref) => ref.subjectId.startsWith('visible'))
            .map((ref) => `${ref.subjectType}:${ref.subjectId}`),
        ),
      ),
    ),
  };
  const researchVisibility: ResearchActivityVisibility = {
    visiblePublications: jest.fn((_viewerId, refs) =>
      Promise.resolve(
        new Set(
          refs
            .filter((ref) => ref.pageId.startsWith('visible'))
            .map((ref) => `${ref.pageId}:${ref.factId}`),
        ),
      ),
    ),
  };
  const reviewVisibility: ResearchReviewVisibility = {
    visibleDecisions: jest.fn((_viewerId, refs) =>
      Promise.resolve(
        new Set(
          refs
            .filter((ref) => ref.pageId.startsWith('visible'))
            .map((ref) => `${ref.pageId}:${ref.revisionId}`),
        ),
      ),
    ),
  };
  const commentVisibility: CommentMentionVisibility = {
    visibleMentions: jest.fn((_viewerId, mentionIds) =>
      Promise.resolve(
        new Set(mentionIds.filter((id) => id.startsWith('visible'))),
      ),
    ),
  };
  const reputationVisibility: ReputationChangeVisibility = {
    visibleEntries: jest.fn((_viewerId, entryIds) =>
      Promise.resolve(
        new Set(entryIds.filter((id) => id.startsWith('visible'))),
      ),
    ),
  };
  const newsVisibility: NewsEditorialVisibility = {
    visibleDecisions: jest.fn((_viewerId, decisionIds) =>
      Promise.resolve(
        new Set(decisionIds.filter((id) => id.startsWith('visible'))),
      ),
    ),
  };
  const forumNewsVisibility: ForumNewsLinkVisibility = {
    visibleLinks: jest.fn((_viewerId, refs) =>
      Promise.resolve(
        new Set(
          refs
            .filter((ref) => ref.topicId.startsWith('visible'))
            .map(
              (ref) =>
                `${ref.articleId}:${ref.topicId}:${ref.linkedAt.toISOString()}`,
            ),
        ),
      ),
    ),
  };
  const privateMessageVisibility: PrivateMessageVisibility = {
    visibleMessages: jest.fn((_viewerId, messageIds) =>
      Promise.resolve(
        new Set(messageIds.filter((id) => id.startsWith('visible'))),
      ),
    ),
  };
  return {
    service: new UnifiedNotificationFeedService(
      source,
      forumVisibility,
      researchVisibility,
      reviewVisibility,
      commentVisibility,
      reputationVisibility,
      newsVisibility,
      forumNewsVisibility,
      privateMessageVisibility,
    ),
    markRead,
  };
}

describe('UnifiedNotificationFeedService', () => {
  it('hides a removed Forum News discussion link', async () => {
    const allowed = {
      ...row('visible-link', 2, 'FORUM_NEWS_LINK'),
      forumTopicId: 'visible-topic',
      newsArticleId: 'article',
      sourceActivatedAt: at(2),
    };
    const removed = {
      ...row('hidden-link', 1, 'FORUM_NEWS_LINK'),
      forumTopicId: 'hidden-topic',
      newsArticleId: 'article',
      sourceActivatedAt: at(1),
    };
    const { service } = setup([allowed, removed]);
    expect(
      (await service.page('recipient', null, 20)).items.map((item) => item.id),
    ).toEqual(['visible-link']);
    expect(await service.unreadCount('recipient')).toBe(1);
  });
  it('shows only currently authorized News decisions', async () => {
    const allowed = {
      ...row('visible-news', 2, 'NEWS_EDITORIAL'),
      newsDecisionId: 'visible-decision',
    };
    const denied = {
      ...row('hidden-news', 1, 'NEWS_EDITORIAL'),
      newsDecisionId: 'hidden-decision',
    };
    const { service } = setup([allowed, denied]);
    expect(
      (await service.page('recipient', null, 20)).items.map((item) => item.id),
    ).toEqual(['visible-news']);
    expect(await service.unreadCount('recipient')).toBe(1);
  });
  it('hides reversed reputation entries from list and unread count', async () => {
    const visible = {
      ...row('visible-change', 2, 'REPUTATION_CHANGE'),
      reputationEntryId: 'visible-entry',
    };
    const reversed = {
      ...row('hidden-change', 1, 'REPUTATION_CHANGE'),
      reputationEntryId: 'hidden-entry',
    };
    const { service } = setup([visible, reversed]);
    expect(
      (await service.page('recipient', null, 20)).items.map((item) => item.id),
    ).toEqual(['visible-change']);
    expect(await service.unreadCount('recipient')).toBe(1);
  });
  it('counts only comment mentions that remain visible at read time', async () => {
    const { service } = setup([
      row('visible-comment', 2, 'COMMENT_MENTION'),
      row('hidden-comment', 1, 'COMMENT_MENTION'),
    ]);
    expect(
      (await service.page('recipient', null, 20)).items.map((item) => item.id),
    ).toEqual(['visible-comment']);
    expect(await service.unreadCount('recipient')).toBe(1);
  });
  it('filters private message notifications after participant history is hidden', async () => {
    const { service, markRead } = setup([
      row('visible-message', 2, 'DIRECT_MESSAGE'),
      row('hidden-message', 1, 'DIRECT_MESSAGE'),
    ]);
    expect(
      (await service.page('recipient', null, 20)).items.map((item) => item.id),
    ).toEqual(['visible-message']);
    expect(await service.unreadCount('recipient')).toBe(1);
    await service.markRead('recipient', 'DIRECT_MESSAGE', 'hidden-message');
    expect(markRead).not.toHaveBeenCalled();
  });
  it('finds older visible entries after more than 200 hidden rows and counts only visible unread', async () => {
    const hidden = Array.from({ length: 210 }, (_, index) =>
      row(`hidden-${index}`, index + 10, 'FORUM_MENTION'),
    );
    const { service } = setup([
      ...hidden,
      row('visible-subscription', 2, 'RESEARCH_SUBSCRIPTION'),
      row('visible-review', 1, 'RESEARCH_REVIEW'),
    ]);

    const page = await service.page('recipient', null, 20);
    expect(page.items.map((item) => item.id)).toEqual([
      'visible-subscription',
      'visible-review',
    ]);
    expect(page.nextCursor).toBeNull();
    expect(page.unread).toBe(2);
    expect(await service.unreadCount('recipient')).toBe(2);
  });

  it('pages without duplicating visible rows and reads only currently visible entries', async () => {
    const { service, markRead } = setup([
      row('visible-new', 3, 'FORUM_MENTION'),
      row('hidden-middle', 2, 'RESEARCH_MENTION'),
      row('visible-old', 1, 'RESEARCH_REVIEW'),
    ]);
    const first = await service.page('recipient', null, 1);
    expect(first.items.map((item) => item.id)).toEqual(['visible-new']);
    expect(first.nextCursor).toBeTruthy();
    const second = await service.page('recipient', first.nextCursor, 1);
    expect(second.items.map((item) => item.id)).toEqual(['visible-old']);
    expect(second.nextCursor).toBeNull();

    expect(
      await service.markRead('recipient', 'RESEARCH_MENTION', 'hidden-middle'),
    ).toBe(2);
    expect(markRead).not.toHaveBeenCalled();
    expect(
      await service.markRead('recipient', 'FORUM_MENTION', 'visible-new'),
    ).toBe(1);
    expect(markRead).toHaveBeenCalledWith('recipient', 'FORUM_MENTION', [
      'visible-new',
    ]);
    expect(await service.markAllRead('recipient')).toBe(0);
    expect(await service.unreadCount('recipient')).toBe(0);
  });

  it('rejects a malformed cursor', async () => {
    const { service } = setup([]);
    await expect(service.page('recipient', 'invalid$', 20)).rejects.toThrow(
      'Invalid notification cursor',
    );
  });
});
