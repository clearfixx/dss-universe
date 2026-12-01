/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-reports.ts
 *
 * 🎯 Purpose:
 * Reports of forum posts (owner 2026-11-30): filing, the moderators' queue
 * grouped by post, and dismissing a false report.
 *
 * 🧠 Responsibilities:
 * • a member reports a visible post of someone else once while it is open;
 * • each moderator sees only posts of sections they may moderate;
 * • hides the text of a post once enough different members report it;
 * • every decision is audited.
 *
 * ⚠️ Important:
 * Hiding or deleting a post closes its open reports as upheld inside the
 * moderation transaction. Reporter names are for moderators only. Auto-hiding
 * never changes the post state, so counters and the topic stay as they are.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ForumReportCategory } from '../domain/types/forum-report.type';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import {
  AUTOHIDE_DEFAULT_THRESHOLD,
  AUTOHIDE_MAX_THRESHOLD,
  reporterCountsSince,
} from '../domain/forum-autohide.rules';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import { ForumTopicsService } from './prisma-forum-topics';

export const REPORT_COMMENT_MAX = 500;
const SETTINGS_ID = 'forum';
/** Newest open reports considered by the queue. */
const QUEUE_WINDOW = 500;
const EXCERPT_LENGTH = 200;

export type ForumReportView = {
  reporterId: string;
  category: ForumReportCategory;
  comment: string | null;
  createdAt: Date;
};

export type ForumReportedPost = {
  postId: string;
  postNumber: number;
  topicId: string;
  topicTitle: string;
  forumTitle: string;
  authorId: string;
  excerpt: string;
  /** The text is already hidden from readers by the reports. */
  autoHidden: boolean;
  /** The reason named most often. */
  category: ForumReportCategory;
  reports: ForumReportView[];
};

@Injectable()
export class ForumReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
  ) {}

  async autoHideThreshold(): Promise<number> {
    const row = await this.prisma.forumReportSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: { autoHideThreshold: true },
    });
    return row?.autoHideThreshold ?? AUTOHIDE_DEFAULT_THRESHOLD;
  }

  /** Administrators choose the threshold; 0 turns auto-hiding off. */
  async setAutoHideThreshold(
    actorId: string,
    threshold: number,
  ): Promise<number> {
    const viewer = await this.viewer(actorId);
    if (!viewer.seesAllCategories) this.denied();
    if (
      !Number.isInteger(threshold) ||
      threshold < 0 ||
      threshold > AUTOHIDE_MAX_THRESHOLD
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        `The threshold is 0 to ${AUTOHIDE_MAX_THRESHOLD}.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.forumReportSettings.upsert({
        where: { id: SETTINGS_ID },
        create: {
          id: SETTINGS_ID,
          autoHideThreshold: threshold,
          updatedById: actorId,
        },
        update: { autoHideThreshold: threshold, updatedById: actorId },
      });
      await this.audit.append(tx, {
        action: 'forum.report_settings_updated',
        actorType: 'USER',
        actorId,
        targetType: 'ForumReportSettings',
        targetId: SETTINGS_ID,
        metadata: { autoHideThreshold: threshold },
      });
    });
    return threshold;
  }

  async report(
    actorId: string,
    postId: string,
    category: ForumReportCategory,
    comment: string | null,
  ): Promise<boolean> {
    const viewer = await this.viewer(actorId);
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, authorId: true, state: true, number: true },
    });
    if (!post) this.notFound();
    // Throws when the reporter may not read the topic.
    await this.topics.visibleTopic(post.topicId, viewer);
    if (post.state !== 'VISIBLE') this.notFound();
    if (post.authorId === actorId) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'You cannot report your own post.',
      );
    }
    const text = comment?.trim() || null;
    if (text && text.length > REPORT_COMMENT_MAX) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        `The explanation may be at most ${REPORT_COMMENT_MAX} characters.`,
      );
    }
    if (category === ForumReportCategory.OTHER && !text) {
      throw new ForumCommandError('INVALID_INPUT', 'Explain the reason.');
    }
    // Posts of the team are only queued, never hidden automatically.
    const threshold = (await this.moderates(
      await this.viewers.read(post.authorId, new Date()),
      post.topicId,
    ))
      ? 0
      : await this.autoHideThreshold();
    await this.prisma.$transaction(async (tx) => {
      // Serialises reports of one post, so the count below is complete.
      await tx.$queryRaw`SELECT "id" FROM "forum_posts" WHERE "id" = ${postId} FOR UPDATE`;
      // The partial unique index settles concurrent duplicates.
      const created = await tx.forumPostReport.createMany({
        data: [
          {
            id: randomUUID(),
            postId,
            reporterId: actorId,
            category,
            comment: text,
          },
        ],
        skipDuplicates: true,
      });
      if (created.count !== 1) {
        throw new ForumCommandError(
          'CONFLICT',
          'You have already reported this post.',
        );
      }
      await this.record(tx, actorId, postId, 'forum.post_reported', {
        category,
        number: post.number,
      });
      if (threshold > 0) {
        await this.autoHide(tx, actorId, postId, post.number, threshold);
      }
    });
    return true;
  }

  /**
   * Counts the different members with an open report who are old enough.
   * Someone whose report of this post was once found false does not count,
   * so the same group cannot hide it again.
   */
  private async autoHide(
    tx: TransactionClient,
    actorId: string,
    postId: string,
    number: number,
    threshold: number,
  ) {
    const dismissed = await tx.forumPostReport.findMany({
      where: { postId, status: 'DISMISSED' },
      select: { reporterId: true },
    });
    const reporters = await tx.forumPostReport.count({
      where: {
        postId,
        status: 'OPEN',
        reporterId: { notIn: dismissed.map(({ reporterId }) => reporterId) },
        reporter: { createdAt: { lte: reporterCountsSince(new Date()) } },
      },
    });
    if (reporters < threshold) return;
    const hidden = await tx.forumPost.updateMany({
      where: { id: postId, state: 'VISIBLE', autoHiddenAt: null },
      data: { autoHiddenAt: new Date() },
    });
    if (hidden.count !== 1) return;
    await this.record(tx, actorId, postId, 'forum.post_auto_hidden', {
      reporters,
      threshold,
      number,
    });
  }

  /** Reported posts the actor may moderate, most reported first. */
  async queue(
    actorId: string,
    limit: number,
    autoHiddenOnly = false,
  ): Promise<{ total: number; items: ForumReportedPost[] }> {
    const viewer = await this.viewer(actorId);
    const rows = await this.prisma.forumPostReport.findMany({
      where: {
        status: 'OPEN',
        post: {
          state: 'VISIBLE',
          topic: { state: { not: 'TRASHED' } },
          ...(autoHiddenOnly ? { autoHiddenAt: { not: null } } : {}),
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: QUEUE_WINDOW,
      select: {
        reporterId: true,
        category: true,
        comment: true,
        createdAt: true,
        post: {
          select: {
            id: true,
            number: true,
            topicId: true,
            authorId: true,
            plainText: true,
            autoHiddenAt: true,
            topic: {
              select: { title: true, forum: { select: { title: true } } },
            },
          },
        },
      },
    });
    const moderated = new Map<string, boolean>();
    const posts = new Map<string, ForumReportedPost>();
    for (const row of rows) {
      const { post } = row;
      let allowed = moderated.get(post.topicId);
      if (allowed === undefined) {
        allowed = await this.moderates(viewer, post.topicId);
        moderated.set(post.topicId, allowed);
      }
      if (!allowed) continue;
      const entry = posts.get(post.id) ?? {
        postId: post.id,
        postNumber: post.number,
        topicId: post.topicId,
        topicTitle: post.topic.title,
        forumTitle: post.topic.forum.title,
        authorId: post.authorId,
        excerpt: post.plainText
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, EXCERPT_LENGTH),
        autoHidden: post.autoHiddenAt !== null,
        category: row.category,
        reports: [],
      };
      entry.reports.push({
        reporterId: row.reporterId,
        category: row.category,
        comment: row.comment,
        createdAt: row.createdAt,
      });
      posts.set(post.id, entry);
    }
    const items = [...posts.values()].map((entry) => ({
      ...entry,
      category: mostNamed(entry.reports),
    }));
    // The sort is stable, so equally reported posts stay newest first.
    items.sort((a, b) => b.reports.length - a.reports.length);
    return { total: items.length, items: items.slice(0, limit) };
  }

  /** «Скарга хибна»: closes the open reports and leaves the post. */
  async dismiss(actorId: string, postId: string): Promise<number> {
    const viewer = await this.viewer(actorId);
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, number: true },
    });
    if (!post) this.notFound();
    if (!(await this.moderates(viewer, post.topicId))) this.denied();
    return this.prisma.$transaction(async (tx) => {
      const closed = await tx.forumPostReport.updateMany({
        where: { postId, status: 'OPEN' },
        data: {
          status: 'DISMISSED',
          resolvedById: actorId,
          resolvedAt: new Date(),
        },
      });
      if (closed.count === 0) {
        throw new ForumCommandError('CONFLICT', 'No open reports remain.');
      }
      // A false report gives the text back to readers.
      await tx.forumPost.updateMany({
        where: { id: postId },
        data: { autoHiddenAt: null },
      });
      await this.record(tx, actorId, postId, 'forum.post_reports_dismissed', {
        count: closed.count,
        number: post.number,
      });
      return closed.count;
    });
  }

  private async moderates(
    viewer: ForumViewerFacts,
    topicId: string,
  ): Promise<boolean> {
    try {
      const { categoryId, forum } = await this.topics.visibleTopic(
        topicId,
        viewer,
      );
      return await this.topics.isModerator(viewer, categoryId, forum);
    } catch (error) {
      // A topic the viewer cannot see is not theirs to moderate.
      if (error instanceof ForumCommandError) return false;
      throw error;
    }
  }

  private async viewer(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) this.denied();
    return viewer;
  }

  private record(
    tx: TransactionClient,
    actorId: string,
    postId: string,
    action: string,
    metadata: Record<string, string | number>,
  ) {
    return this.audit.append(tx, {
      action,
      actorType: 'USER',
      actorId,
      targetType: 'ForumPost',
      targetId: postId,
      metadata,
    });
  }

  private denied(): never {
    throw new ForumCommandError('ACCESS_DENIED', 'Insufficient permissions.');
  }

  private notFound(): never {
    throw new ForumCommandError('NOT_FOUND', 'Post was not found.');
  }
}

function mostNamed(reports: readonly ForumReportView[]): ForumReportCategory {
  const counts = new Map<ForumReportCategory, number>();
  for (const { category } of reports) {
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}
