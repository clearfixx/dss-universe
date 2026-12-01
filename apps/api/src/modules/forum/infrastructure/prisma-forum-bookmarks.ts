/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-bookmarks.ts
 *
 * 🎯 Purpose:
 * Private bookmarks of forum posts: saving, removing and the member's list.
 *
 * ⚠️ Important:
 * A saved post is listed only while the member may still read it. The excerpt
 * is left out for hidden blocks and for text hidden by reports.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';

import { PrismaService } from '@api/core/database';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import { ForumTopicsService } from './prisma-forum-topics';

export const BOOKMARKS_PER_MEMBER = 500;
const EXCERPT_LENGTH = 200;

export type ForumBookmarkView = {
  postId: string;
  postNumber: number;
  topicId: string;
  topicTitle: string;
  forumTitle: string;
  authorId: string;
  /** Null when the list must not repeat the text. */
  excerpt: string | null;
  savedAt: Date;
};

@Injectable()
export class ForumBookmarksService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
  ) {}

  /** Idempotent; returns whether the post is saved afterwards. */
  async set(actorId: string, postId: string, saved: boolean) {
    const viewer = await this.viewer(actorId);
    if (!saved) {
      // Removing needs no access: the member only forgets their own mark.
      await this.prisma.forumPostBookmark.deleteMany({
        where: { userId: actorId, postId },
      });
      return false;
    }
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, state: true },
    });
    if (!post) this.notFound();
    await this.topics.visibleTopic(post.topicId, viewer);
    if (post.state !== 'VISIBLE') this.notFound();
    await this.prisma.$transaction(async (tx) => {
      // Serialises one member's saves, so the limit holds.
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${actorId} FOR UPDATE`;
      const others = await tx.forumPostBookmark.count({
        where: { userId: actorId, postId: { not: postId } },
      });
      if (others >= BOOKMARKS_PER_MEMBER) {
        throw new ForumCommandError(
          'CONFLICT',
          `At most ${BOOKMARKS_PER_MEMBER} posts can be saved.`,
        );
      }
      await tx.forumPostBookmark.createMany({
        data: [{ userId: actorId, postId }],
        skipDuplicates: true,
      });
    });
    return true;
  }

  /** Newest first. */
  async list(
    actorId: string,
    page: number,
    limit: number,
  ): Promise<{ total: number; items: ForumBookmarkView[] }> {
    const viewer = await this.viewer(actorId);
    const rows = await this.prisma.forumPostBookmark.findMany({
      where: {
        userId: actorId,
        post: { state: 'VISIBLE', topic: { state: { not: 'TRASHED' } } },
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'asc' }],
      take: BOOKMARKS_PER_MEMBER,
      select: {
        createdAt: true,
        post: {
          select: {
            id: true,
            number: true,
            topicId: true,
            authorId: true,
            plainText: true,
            document: true,
            autoHiddenAt: true,
            topic: {
              select: { title: true, forum: { select: { title: true } } },
            },
          },
        },
      },
    });
    const readable = new Map<string, boolean>();
    for (const { post } of rows) {
      if (!readable.has(post.topicId)) {
        readable.set(post.topicId, await this.reads(viewer, post.topicId));
      }
    }
    const visible = rows.filter(({ post }) => readable.get(post.topicId));
    const start = (Math.max(1, page) - 1) * limit;
    return {
      total: visible.length,
      items: visible.slice(start, start + limit).map(({ createdAt, post }) => ({
        postId: post.id,
        postNumber: post.number,
        topicId: post.topicId,
        topicTitle: post.topic.title,
        forumTitle: post.topic.forum.title,
        authorId: post.authorId,
        excerpt:
          post.autoHiddenAt !== null || isGatedText(post.document)
            ? null
            : post.plainText
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, EXCERPT_LENGTH),
        savedAt: createdAt,
      })),
    };
  }

  private async reads(
    viewer: ForumViewerFacts,
    topicId: string,
  ): Promise<boolean> {
    try {
      await this.topics.visibleTopic(topicId, viewer);
      return true;
    } catch (error) {
      if (error instanceof ForumCommandError) return false;
      throw error;
    }
  }

  private async viewer(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) {
      throw new ForumCommandError('ACCESS_DENIED', 'Sign in first.');
    }
    return viewer;
  }

  private notFound(): never {
    throw new ForumCommandError('NOT_FOUND', 'Post was not found.');
  }
}

/** Hidden blocks and files with conditions must not leak into the list. */
function isGatedText(document: unknown): boolean {
  const json = JSON.stringify(document);
  return json.includes('"contentGate"') || json.includes('"gateId"');
}
