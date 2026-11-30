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
 * • every decision is audited.
 *
 * ⚠️ Important:
 * Hiding or deleting a post closes its open reports as upheld inside the
 * moderation transaction. Reporter names are for moderators only.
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
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import { ForumTopicsService } from './prisma-forum-topics';

export const REPORT_COMMENT_MAX = 500;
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
    await this.prisma.$transaction(async (tx) => {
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
    });
    return true;
  }

  /** Reported posts the actor may moderate, most reported first. */
  async queue(
    actorId: string,
    limit: number,
  ): Promise<{ total: number; items: ForumReportedPost[] }> {
    const viewer = await this.viewer(actorId);
    const rows = await this.prisma.forumPostReport.findMany({
      where: {
        status: 'OPEN',
        post: { state: 'VISIBLE', topic: { state: { not: 'TRASHED' } } },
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
