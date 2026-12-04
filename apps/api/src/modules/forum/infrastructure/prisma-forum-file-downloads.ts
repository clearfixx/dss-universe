/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-file-downloads.ts
 *
 * 🎯 Purpose:
 * Counted downloads of files attached to posts, and who made them (owner
 * 2026-12-03/04).
 *
 * ⚠️ Important:
 * A link is issued only for a file of the post exactly as the viewer reads
 * it. The counter leaves out the file owner's own downloads; the list is
 * for the owner and administrators.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable, Optional } from '@nestjs/common';
import { collectEditorMediaIds } from '@dss/editor';
import { PrismaService } from '@api/core/database';
import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { FORUM_POST_MEDIA, type ForumPostMedia } from './forum-post-media.port';
import { ForumTopicsService } from './prisma-forum-topics';

const LIST_LIMIT = 200;

export type ForumFileStats = Readonly<{
  /** Downloads by everyone except the file owner. */
  counts: ReadonlyMap<string, number>;
  canSeeDownloaders: boolean;
}>;

@Injectable()
export class ForumFileDownloadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly topics: ForumTopicsService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    @Optional()
    @Inject(FORUM_POST_MEDIA)
    private readonly media?: ForumPostMedia,
  ) {}

  /** Records the download and returns a short-lived link to the file. */
  async download(
    actorId: string,
    postId: string,
    mediaId: string,
  ): Promise<string> {
    const post = await this.topics.readablePost(actorId, postId);
    const attached = post.documentJson
      ? collectEditorMediaIds(
          JSON.parse(post.documentJson) as Parameters<
            typeof collectEditorMediaIds
          >[0],
          ['attachment'],
        )
      : [];
    const [file] =
      this.media && attached.includes(mediaId)
        ? await this.media.attachments(
            postId,
            { inline: [], attached: [mediaId] },
            actorId,
          )
        : [];
    if (!file?.downloadUrl) {
      throw new ForumCommandError('NOT_FOUND', 'File was not found.');
    }
    await this.prisma.forumFileDownload.upsert({
      where: {
        postId_mediaId_userId: { postId, mediaId, userId: actorId },
      },
      create: { postId, mediaId, userId: actorId },
      update: { count: { increment: 1 }, lastAt: new Date() },
    });
    return file.downloadUrl;
  }

  async stats(
    viewerId: string | null,
    post: Readonly<{ id: string; authorId: string }>,
    mediaIds: readonly string[],
  ): Promise<ForumFileStats> {
    const rows = await this.prisma.forumFileDownload.groupBy({
      by: ['mediaId'],
      where: {
        postId: post.id,
        mediaId: { in: [...mediaIds] },
        userId: { not: post.authorId },
      },
      _sum: { count: true },
    });
    return {
      counts: new Map(rows.map((row) => [row.mediaId, row._sum.count ?? 0])),
      canSeeDownloaders: await this.maySee(viewerId, post.authorId),
    };
  }

  /** Newest downloads first; one row per member. */
  async downloaders(actorId: string, postId: string, mediaId: string) {
    const post = await this.topics.readablePost(actorId, postId);
    if (!(await this.maySee(actorId, post.authorId))) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only the file owner and administrators see who downloaded it.',
      );
    }
    const [items, total] = await Promise.all([
      this.prisma.forumFileDownload.findMany({
        where: { postId, mediaId },
        orderBy: [{ lastAt: 'desc' }, { userId: 'asc' }],
        take: LIST_LIMIT,
        select: { userId: true, count: true, lastAt: true },
      }),
      this.prisma.forumFileDownload.count({ where: { postId, mediaId } }),
    ]);
    return { items, total };
  }

  private async maySee(
    viewerId: string | null,
    ownerId: string,
  ): Promise<boolean> {
    if (!viewerId) return false;
    if (viewerId === ownerId) return true;
    return (await this.viewers.read(viewerId, new Date())).seesAllCategories;
  }
}
