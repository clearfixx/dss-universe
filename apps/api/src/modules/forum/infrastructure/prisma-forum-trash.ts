/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-trash.ts
 *
 * 🎯 Purpose:
 * The rest of the forum trash (owner 2026-12-01): deleted replies, the log of
 * erased content, permanent erasure of a trashed topic and the retention
 * period after which the trash erases itself.
 *
 * ⚠️ Important:
 * Erasure and the retention period belong to the platform owner only. The
 * period is off by default and counts from the day it was switched on at the
 * earliest, so enabling it never erases anything at once. Records stay;
 * only content goes. A topic's poll belongs to the Interaction module and is
 * not touched: it stays unreadable with the topic.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import type { Prisma } from '@prisma/client';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { normalizeModerationReason } from '../domain/forum-moderation.rules';
import { eraseForumPost } from './forum-post-erasure';
import { FORUM_POST_MEDIA, type ForumPostMedia } from './forum-post-media.port';
import { ForumTopicsService } from './prisma-forum-topics';

export const FORUM_RETENTION_MAX_DAYS = 365;
export const PURGED_TOPIC_TITLE = 'Очищена тема';
const AUTO_REASON = 'Retention period of the trash ended.';
const SETTINGS_ID = 'forum';
const DAY = 86_400_000;
const MAX_PAGE = 50;
const BATCH = 100;
const EXCERPT = 200;

export type ForumTrashedPost = {
  postId: string;
  number: number;
  topicId: string;
  topicTitle: string;
  forumId: string;
  authorId: string;
  excerpt: string;
  deletedAt: Date | null;
  deletedById: string | null;
  reason: string | null;
};

export type ForumPurgedEntry = {
  kind: 'TOPIC' | 'POST';
  id: string;
  topicId: string;
  forumId: string;
  postNumber: number | null;
  purgedAt: Date;
  purgedById: string | null;
  reason: string | null;
};

@Injectable()
export class ForumTrashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
    @Optional()
    @Inject(FORUM_POST_MEDIA)
    private readonly media?: ForumPostMedia,
  ) {}

  /** Replies deleted from topics that are not themselves in the trash. */
  async posts(
    viewerId: string,
    page: number,
    limit: number,
    forumId: string | null = null,
    search: string | null = null,
  ) {
    const forums = await this.scope(viewerId, forumId);
    const term = search?.trim().slice(0, 100) ?? '';
    const { skip, take, safePage } = paging(page, limit);
    const where: Prisma.ForumPostWhereInput = {
      state: 'DELETED',
      topic: { forumId: { in: forums }, state: { not: 'TRASHED' } },
      ...(term ? { plainText: { contains: term, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.forumPost.findMany({
        where,
        orderBy: [
          { moderatedAt: { sort: 'desc', nulls: 'last' } },
          { id: 'desc' },
        ],
        skip,
        take,
        include: { topic: { select: { title: true, forumId: true } } },
      }),
      this.prisma.forumPost.count({ where }),
    ]);
    const items: ForumTrashedPost[] = rows.map((row) => ({
      postId: row.id,
      number: row.number,
      topicId: row.topicId,
      topicTitle: row.topic.title,
      forumId: row.topic.forumId,
      authorId: row.authorId,
      excerpt: row.plainText.slice(0, EXCERPT),
      deletedAt: row.moderatedAt,
      deletedById: row.moderatedById,
      reason: row.moderationReason,
    }));
    return { items, total, page: safePage, limit: take };
  }

  /** What was erased: whole topics, and posts erased on their own. */
  async purged(viewerId: string, page: number, limit: number) {
    const forums = await this.scope(viewerId, null);
    const { skip, take, safePage } = paging(page, limit);
    const topicWhere: Prisma.ForumTopicWhereInput = {
      forumId: { in: forums },
      purgedAt: { not: null },
    };
    const postWhere: Prisma.ForumPostWhereInput = {
      purgedAt: { not: null },
      topic: { forumId: { in: forums }, purgedAt: null },
    };
    const [topics, posts, topicTotal, postTotal] = await Promise.all([
      this.prisma.forumTopic.findMany({
        where: topicWhere,
        orderBy: [{ purgedAt: 'desc' }, { id: 'desc' }],
        take: skip + take,
      }),
      this.prisma.forumPost.findMany({
        where: postWhere,
        orderBy: [{ purgedAt: 'desc' }, { id: 'desc' }],
        take: skip + take,
        include: { topic: { select: { forumId: true } } },
      }),
      this.prisma.forumTopic.count({ where: topicWhere }),
      this.prisma.forumPost.count({ where: postWhere }),
    ]);
    const items: ForumPurgedEntry[] = [
      ...topics.map((row) => ({
        kind: 'TOPIC' as const,
        id: row.id,
        topicId: row.id,
        forumId: row.forumId,
        postNumber: null,
        purgedAt: row.purgedAt!,
        purgedById: row.purgedById,
        reason: row.purgeReason,
      })),
      ...posts.map((row) => ({
        kind: 'POST' as const,
        id: row.id,
        topicId: row.topicId,
        forumId: row.topic.forumId,
        postNumber: row.number,
        purgedAt: row.purgedAt!,
        purgedById: row.purgedById,
        reason: row.purgeReason,
      })),
    ]
      .sort((a, b) => b.purgedAt.getTime() - a.purgedAt.getTime())
      .slice(skip, skip + take);
    return {
      items,
      total: topicTotal + postTotal,
      page: safePage,
      limit: take,
    };
  }

  async purgeTopic(
    actorId: string,
    topicId: string,
    reason: string,
  ): Promise<boolean> {
    await this.requireOwner(actorId);
    const text = normalizeModerationReason(reason);
    const topic = await this.prisma.forumTopic.findUnique({
      where: { id: topicId },
      select: { state: true, purgedAt: true },
    });
    if (!topic) {
      throw new ForumCommandError('NOT_FOUND', 'Topic was not found.');
    }
    if (topic.state !== 'TRASHED' || topic.purgedAt) {
      throw new ForumCommandError(
        'CONFLICT',
        'Only a topic in the trash can be erased.',
      );
    }
    const done = await this.erase(topicId, actorId, text, 'USER', new Date());
    if (!done) {
      throw new ForumCommandError('CONFLICT', 'The topic state changed.');
    }
    return true;
  }

  async retention(actorId: string) {
    const viewer = await this.viewers.read(actorId, new Date());
    if ((await this.topics.moderatedForumIds(viewer)).length === 0) {
      denied('Only moderators can read the trash settings.');
    }
    const row = await this.prisma.forumTrashSettings.findUnique({
      where: { id: SETTINGS_ID },
    });
    return {
      retentionDays: row?.retentionDays ?? 0,
      enabledAt: row?.enabledAt ?? null,
      canManage: viewer.canPurgeContent,
    };
  }

  async setRetention(actorId: string, days: number) {
    await this.requireOwner(actorId);
    if (
      !Number.isInteger(days) ||
      days < 0 ||
      days > FORUM_RETENTION_MAX_DAYS
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        `Retention is 0 to ${FORUM_RETENTION_MAX_DAYS} days.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.forumTrashSettings.findUnique({
        where: { id: SETTINGS_ID },
      });
      const enabledAt = days === 0 ? null : (current?.enabledAt ?? new Date());
      const data = { retentionDays: days, enabledAt, updatedById: actorId };
      await tx.forumTrashSettings.upsert({
        where: { id: SETTINGS_ID },
        create: { id: SETTINGS_ID, ...data },
        update: data,
      });
      await this.audit.append(tx, {
        action: 'forum.trash_settings_updated',
        actorType: 'USER',
        actorId,
        targetType: 'ForumSettings',
        targetId: SETTINGS_ID,
        metadata: { from: current?.retentionDays ?? 0, to: days },
      });
    });
    return this.retention(actorId);
  }

  /**
   * Erases whatever has outlived the retention period. Does nothing when the
   * period is off or when the account that set it is no longer the owner.
   */
  async purgeExpired(now = new Date()): Promise<number> {
    const settings = await this.prisma.forumTrashSettings.findUnique({
      where: { id: SETTINGS_ID },
    });
    if (!settings?.retentionDays || !settings.enabledAt) return 0;
    const owner = await this.viewers.read(settings.updatedById, now);
    if (!owner.canPurgeContent) return 0;
    const cutoff = new Date(now.getTime() - settings.retentionDays * DAY);
    if (settings.enabledAt > cutoff) return 0;

    let erased = 0;
    const topics = await this.prisma.forumTopic.findMany({
      where: { state: 'TRASHED', purgedAt: null, trashedAt: { lte: cutoff } },
      select: { id: true },
      orderBy: { trashedAt: 'asc' },
      take: BATCH,
    });
    for (const { id } of topics) {
      if (
        await this.erase(
          id,
          settings.updatedById,
          AUTO_REASON,
          'SYSTEM',
          cutoff,
        )
      ) {
        erased++;
      }
    }
    const posts = await this.prisma.forumPost.findMany({
      where: {
        state: 'DELETED',
        moderatedAt: { lte: cutoff },
        topic: { state: { not: 'TRASHED' } },
      },
      select: { id: true, topicId: true, number: true },
      orderBy: { moderatedAt: 'asc' },
      take: BATCH,
    });
    for (const post of posts) {
      const done = await this.prisma.$transaction(async (tx) => {
        // Someone may have restored it since the list was read.
        const claimed = await tx.forumPost.updateMany({
          where: {
            id: post.id,
            state: 'DELETED',
            moderatedAt: { lte: cutoff },
          },
          data: { state: 'DELETED' },
        });
        if (claimed.count !== 1) return false;
        await eraseForumPost(
          tx,
          post.id,
          settings.updatedById,
          AUTO_REASON,
          this.media,
        );
        await this.record(tx, 'SYSTEM', null, 'ForumPost', post.id, 'post', {
          topicId: post.topicId,
          number: post.number,
          reason: AUTO_REASON,
        });
        return true;
      });
      if (done) erased++;
    }
    return erased;
  }

  private erase(
    topicId: string,
    actorId: string,
    reason: string,
    actorType: 'USER' | 'SYSTEM',
    trashedBefore: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        // Claim first, so a concurrent restore cannot slip in between.
        const claimed = await tx.forumTopic.updateMany({
          where: {
            id: topicId,
            state: 'TRASHED',
            purgedAt: null,
            ...(actorType === 'SYSTEM'
              ? { trashedAt: { lte: trashedBefore } }
              : {}),
          },
          data: {
            title: PURGED_TOPIC_TITLE,
            purgedAt: new Date(),
            purgedById: actorId,
            purgeReason: reason,
            trashComment: null,
          },
        });
        if (claimed.count !== 1) return false;
        const posts = await tx.forumPost.findMany({
          where: { topicId, state: { not: 'PURGED' } },
          select: { id: true },
        });
        for (const { id } of posts) {
          await eraseForumPost(tx, id, actorId, reason, this.media);
        }
        await tx.forumSubmission.updateMany({
          where: { topicId },
          data: { payload: {}, excerpt: '' },
        });
        await tx.forumTopicTag.deleteMany({ where: { topicId } });
        await this.record(
          tx,
          actorType,
          actorType === 'USER' ? actorId : null,
          'ForumTopic',
          topicId,
          'topic',
          { posts: posts.length, reason },
        );
        return true;
      },
      { timeout: 60_000 },
    );
  }

  private async record(
    tx: TransactionClient,
    actorType: 'USER' | 'SYSTEM',
    actorId: string | null,
    targetType: 'ForumTopic' | 'ForumPost',
    targetId: string,
    kind: 'topic' | 'post',
    metadata: Record<string, string | number>,
  ): Promise<void> {
    await this.audit.append(tx, {
      action: `forum.${kind}_purged`,
      actorType,
      ...(actorId ? { actorId } : {}),
      targetType,
      targetId,
      metadata,
    });
    await this.outbox.append(
      tx,
      createEventEnvelope({
        name: `forum.${kind}.purged.v1`,
        version: 1,
        category: 'integration',
        producer: 'dss.api.forum',
        ...(actorId ? { actorId } : {}),
        aggregate: { type: targetType, id: targetId },
        payload: { targetId, ...metadata },
      }),
    );
  }

  private async scope(viewerId: string, forumId: string | null) {
    const viewer = await this.viewers.read(viewerId, new Date());
    const moderated = await this.topics.moderatedForumIds(viewer);
    if (moderated.length === 0) denied('Only moderators can open the trash.');
    if (forumId === null) return moderated;
    if (!moderated.includes(forumId)) {
      throw new ForumCommandError('NOT_FOUND', 'Forum was not found.');
    }
    return [forumId];
  }

  private async requireOwner(actorId: string): Promise<void> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (!viewer.canPurgeContent) {
      denied('Purging requires verified platform ownership.');
    }
  }
}

@Injectable()
export class ForumTrashPurgeRunner
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(ForumTrashPurgeRunner.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    private readonly trash: ForumTrashService,
  ) {}

  onModuleInit(): void {
    // Shares the forum housekeeping interval; 0 turns it off.
    const interval = Number(
      this.config.get('FORUM_AUTO_CLOSE_INTERVAL_MS', 3_600_000),
    );
    if (!Number.isFinite(interval) || interval <= 0) return;
    this.timer = setInterval(() => void this.runOnce(), interval);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async runOnce(): Promise<void> {
    try {
      const erased = await this.trash.purgeExpired();
      if (erased > 0) this.logger.log(`Erased ${erased} expired trash items.`);
    } catch (error) {
      this.logger.error('Forum trash retention run failed.', error);
    }
  }
}

function paging(page: number, limit: number) {
  const take = Math.min(MAX_PAGE, Math.max(1, Math.trunc(limit) || 1));
  const safePage = Math.min(1000, Math.max(1, Math.trunc(page) || 1));
  return { take, safePage, skip: (safePage - 1) * take };
}

function denied(message: string): never {
  throw new ForumCommandError('ACCESS_DENIED', message);
}
