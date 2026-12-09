/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/infrastructure/prisma-unified-inbox-source.ts
 *
 * 🎯 Purpose:
 * Keyset scan of existing inbox tables and the Phase 15 recipient projection. Their writes and
 * source-specific read APIs remain intact during the Phase 15 migration.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import {
  type InboxCursor,
  type NotificationKind,
  type UnifiedInboxRow,
  type UnifiedInboxSource,
} from '../contracts/unified-inbox-source.contract';

function boundary(
  field: 'createdAt' | 'occurredAt',
  kind: NotificationKind,
  before: InboxCursor | null,
) {
  if (!before) return {};
  const earlier = { [field]: { lt: before.at } };
  const sameTime = { [field]: before.at };
  if (kind < before.kind) return { OR: [earlier, sameTime] };
  if (kind === before.kind)
    return { OR: [earlier, { ...sameTime, id: { lt: before.id } }] };
  return { OR: [earlier] };
}

function newestFirst(a: UnifiedInboxRow, b: UnifiedInboxRow): number {
  const time = b.at.getTime() - a.at.getTime();
  if (time !== 0) return time;
  if (a.kind !== b.kind) return a.kind < b.kind ? 1 : -1;
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1;
}

@Injectable()
export class PrismaUnifiedInboxSource implements UnifiedInboxSource {
  constructor(private readonly prisma: PrismaService) {}

  async scan(
    recipientId: string,
    before: InboxCursor | null,
    limit: number,
  ): Promise<UnifiedInboxRow[]> {
    const take = Math.min(100, Math.max(1, Math.trunc(limit)));
    const [
      mentions,
      researchMentions,
      reviews,
      subscriptions,
      forumSubscriptions,
      commentMentions,
      reputationChanges,
      newsEditorial,
      forumNewsLinks,
      directMessages,
    ] = await Promise.all([
      this.prisma.mentionNotification.findMany({
        where: {
          recipientId,
          sourceType: 'ForumPost',
          retractedAt: null,
          ...boundary('createdAt', 'FORUM_MENTION', before),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          actorId: true,
          createdAt: true,
          readAt: true,
        },
      }),
      this.prisma.researchMentionNotification.findMany({
        where: {
          recipientId,
          ...boundary('occurredAt', 'RESEARCH_MENTION', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          pageId: true,
          factId: true,
          sourceRevisionId: true,
          actorId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.researchReviewNotification.findMany({
        where: {
          recipientId,
          ...boundary('occurredAt', 'RESEARCH_REVIEW', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          pageId: true,
          revisionId: true,
          actorId: true,
          kind: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.researchSubscriptionNotification.findMany({
        where: {
          recipientId,
          retractedAt: null,
          ...boundary('occurredAt', 'RESEARCH_SUBSCRIPTION', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          pageId: true,
          factId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'FORUM_SUBSCRIPTION',
          retractedAt: null,
          ...boundary('occurredAt', 'FORUM_SUBSCRIPTION', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          actorId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'COMMENT_MENTION',
          sourceType: 'Mention',
          retractedAt: null,
          ...boundary('occurredAt', 'COMMENT_MENTION', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          actorId: true,
          commentId: true,
          interactionTargetId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'REPUTATION_CHANGE',
          sourceType: 'ReputationEntry',
          retractedAt: null,
          ...boundary('occurredAt', 'REPUTATION_CHANGE', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          actorId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'NEWS_EDITORIAL',
          sourceType: 'NewsEditorialDecision',
          retractedAt: null,
          ...boundary('occurredAt', 'NEWS_EDITORIAL', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          newsArticleId: true,
          actorId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'FORUM_NEWS_LINK',
          sourceType: 'ForumTopic',
          retractedAt: null,
          ...boundary('occurredAt', 'FORUM_NEWS_LINK', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          newsArticleId: true,
          sourceActivatedAt: true,
          actorId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
      this.prisma.domainNotification.findMany({
        where: {
          recipientId,
          kind: 'DIRECT_MESSAGE',
          sourceType: 'PrivateMessage',
          retractedAt: null,
          ...boundary('occurredAt', 'DIRECT_MESSAGE', before),
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          sourceId: true,
          actorId: true,
          interactionTargetId: true,
          occurredAt: true,
          readAt: true,
        },
      }),
    ]);
    const rows: UnifiedInboxRow[] = [
      ...mentions.map((row) => ({
        id: row.id,
        kind: 'FORUM_MENTION' as const,
        at: row.createdAt,
        readAt: row.readAt,
        postId: row.sourceId,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
      })),
      ...researchMentions.map((row) => ({
        id: row.id,
        kind: 'RESEARCH_MENTION' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: row.pageId,
        factId: row.factId,
        revisionId: row.sourceRevisionId,
        actorId: row.actorId,
        reviewKind: null,
      })),
      ...reviews.map((row) => ({
        id: row.id,
        kind: 'RESEARCH_REVIEW' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: row.pageId,
        factId: null,
        revisionId: row.revisionId,
        actorId: row.actorId,
        reviewKind: row.kind,
      })),
      ...subscriptions.map((row) => ({
        id: row.id,
        kind: 'RESEARCH_SUBSCRIPTION' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: row.pageId,
        factId: row.factId,
        revisionId: null,
        actorId: null,
        reviewKind: null,
      })),
      ...forumSubscriptions.map((row) => ({
        id: row.id,
        kind: 'FORUM_SUBSCRIPTION' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: row.sourceId,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
      })),
      ...commentMentions.map((row) => ({
        id: row.id,
        kind: 'COMMENT_MENTION' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: null,
        factId: row.sourceId,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
        commentId: row.commentId,
        interactionTargetId: row.interactionTargetId,
      })),
      ...reputationChanges.map((row) => ({
        id: row.id,
        kind: 'REPUTATION_CHANGE' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
        reputationEntryId: row.sourceId,
      })),
      ...newsEditorial.map((row) => ({
        id: row.id,
        kind: 'NEWS_EDITORIAL' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
        newsArticleId: row.newsArticleId,
        newsDecisionId: row.sourceId,
      })),
      ...forumNewsLinks.map((row) => ({
        id: row.id,
        kind: 'FORUM_NEWS_LINK' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
        newsArticleId: row.newsArticleId,
        forumTopicId: row.sourceId,
        sourceActivatedAt: row.sourceActivatedAt,
      })),
      ...directMessages.map((row) => ({
        id: row.id,
        kind: 'DIRECT_MESSAGE' as const,
        at: row.occurredAt,
        readAt: row.readAt,
        postId: null,
        pageId: null,
        factId: null,
        revisionId: null,
        actorId: row.actorId,
        reviewKind: null,
        privateMessageId: row.sourceId,
        privateConversationId: row.interactionTargetId,
      })),
    ];
    return rows.sort(newestFirst).slice(0, take);
  }

  async markRead(
    recipientId: string,
    kind: NotificationKind,
    ids: readonly string[],
  ): Promise<void> {
    if (ids.length === 0) return;
    const where = { recipientId, id: { in: [...ids] }, readAt: null };
    const data = { readAt: new Date() };
    switch (kind) {
      case 'FORUM_MENTION':
        await this.prisma.mentionNotification.updateMany({
          where: { ...where, retractedAt: null, sourceType: 'ForumPost' },
          data,
        });
        return;
      case 'FORUM_SUBSCRIPTION':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'FORUM_SUBSCRIPTION' },
          data,
        });
        return;
      case 'COMMENT_MENTION':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'COMMENT_MENTION' },
          data,
        });
        return;
      case 'REPUTATION_CHANGE':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'REPUTATION_CHANGE' },
          data,
        });
        return;
      case 'NEWS_EDITORIAL':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'NEWS_EDITORIAL' },
          data,
        });
        return;
      case 'FORUM_NEWS_LINK':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'FORUM_NEWS_LINK' },
          data,
        });
        return;
      case 'DIRECT_MESSAGE':
        await this.prisma.domainNotification.updateMany({
          where: { ...where, retractedAt: null, kind: 'DIRECT_MESSAGE' },
          data,
        });
        return;
      case 'RESEARCH_MENTION':
        await this.prisma.researchMentionNotification.updateMany({
          where,
          data,
        });
        return;
      case 'RESEARCH_REVIEW':
        await this.prisma.researchReviewNotification.updateMany({
          where,
          data,
        });
        return;
      case 'RESEARCH_SUBSCRIPTION':
        await this.prisma.researchSubscriptionNotification.updateMany({
          where: { ...where, retractedAt: null },
          data,
        });
    }
  }
}
