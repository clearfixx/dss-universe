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
 * • The file owner is Media's owner, not the author of the post.
 * • Links and the list of downloaders exist only for a file currently in the
 *   post as the viewer reads it. A file owner also reaches their own file
 *   inside a hidden block, never the rest of the block.
 * • Records outlive removal from a post and reappear if the file returns.
 * • A count is a download link issued, not a confirmed transfer.
 * • The list holds the newest 200 members; `total` counts all.
 *   Paging is a later task.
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
  /** Files the viewer owns. */
  own: ReadonlySet<string>;
  /** Files whose downloaders the viewer may list. */
  listable: ReadonlySet<string>;
}>;

const attachedIds = (documentJson: string) =>
  collectEditorMediaIds(
    JSON.parse(documentJson) as Parameters<typeof collectEditorMediaIds>[0],
    ['attachment'],
  );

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
    const url = await this.currentFile(actorId, postId, mediaId);
    await this.prisma.forumFileDownload.upsert({
      where: {
        postId_mediaId_userId: { postId, mediaId, userId: actorId },
      },
      create: { postId, mediaId, userId: actorId },
      update: { count: { increment: 1 }, lastAt: new Date() },
    });
    return url;
  }

  /**
   * Attachment IDs the viewer is shown: those of the viewer-safe document,
   * plus the viewer's own files from blocks that stay locked for them.
   */
  async listed(
    viewerId: string | null,
    post: Readonly<{ id: string; documentJson: string | null }>,
  ): Promise<string[]> {
    if (!post.documentJson) return [];
    const visible = attachedIds(post.documentJson);
    // Only a redacted document can be missing files of the viewer.
    if (!viewerId || !this.media || !post.documentJson.includes('"gateId"')) {
      return visible;
    }
    const row = await this.prisma.forumPost.findUnique({
      where: { id: post.id },
      select: { document: true },
    });
    if (!row) return visible;
    const all = attachedIds(JSON.stringify(row.document));
    const hidden = all.filter((id) => !visible.includes(id));
    if (!hidden.length) return visible;
    const owners = await this.media.owners(hidden);
    return all.filter(
      (id) => visible.includes(id) || owners.get(id) === viewerId,
    );
  }

  async stats(
    viewerId: string | null,
    postId: string,
    mediaIds: readonly string[],
  ): Promise<ForumFileStats> {
    const owners =
      (await this.media?.owners(mediaIds)) ?? new Map<string, string>();
    const rows = mediaIds.length
      ? await this.prisma.forumFileDownload.groupBy({
          by: ['mediaId'],
          where: {
            postId,
            OR: mediaIds.map((mediaId) => {
              const owner = owners.get(mediaId);
              return { mediaId, ...(owner ? { userId: { not: owner } } : {}) };
            }),
          },
          _sum: { count: true },
        })
      : [];
    const own = new Set(
      mediaIds.filter((id) => viewerId && owners.get(id) === viewerId),
    );
    const administrator = viewerId ? await this.administers(viewerId) : false;
    return {
      counts: new Map(rows.map((row) => [row.mediaId, row._sum.count ?? 0])),
      own,
      listable: administrator ? new Set(mediaIds) : own,
    };
  }

  /** Newest downloads first; one row per member. */
  async downloaders(actorId: string, postId: string, mediaId: string) {
    await this.currentFile(actorId, postId, mediaId);
    const owner = (await this.media?.owners([mediaId]))?.get(mediaId);
    if (owner !== actorId && !(await this.administers(actorId))) {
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

  /** The link of a file currently in the post and open to the viewer. */
  private async currentFile(
    viewerId: string,
    postId: string,
    mediaId: string,
  ): Promise<string> {
    const post = await this.topics.readablePost(viewerId, postId);
    const [file] =
      this.media && (await this.listed(viewerId, post)).includes(mediaId)
        ? await this.media.attachments(
            postId,
            { inline: [], attached: [mediaId] },
            viewerId,
          )
        : [];
    if (!file?.downloadUrl) {
      throw new ForumCommandError('NOT_FOUND', 'File was not found.');
    }
    return file.downloadUrl;
  }

  private async administers(viewerId: string): Promise<boolean> {
    return (await this.viewers.read(viewerId, new Date())).seesAllCategories;
  }
}
