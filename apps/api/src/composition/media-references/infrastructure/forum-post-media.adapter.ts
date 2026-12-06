/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media Reference Composition
 * 📄 File: apps/api/src/composition/media-references/infrastructure/forum-post-media.adapter.ts
 *
 * 🎯 Purpose:
 * Binds Forum's FORUM_POST_MEDIA port to Media's attach policy, signed
 * file links and the shared reference sync.
 *
 * ⚠️ Important:
 * Scope is (ForumPost, postId, forum.post.media). Files are delivered by
 * short-lived signed links, so private files follow the post's own access.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService, type TransactionClient } from '@api/core/database';
import {
  MEDIA_ATTACHMENT_POLICY,
  MEDIA_PUBLICATION_EVIDENCE,
  MEDIA_REFERENCED_LINKS,
  type MediaAttachmentPolicy,
  type MediaPublicationEvidenceReader,
  type MediaReferencedLinks,
} from '@api/modules/media';
import {
  FORUM_POST_MEDIA_PURPOSE,
  type ForumPostAttachment,
  type ForumPostMedia,
  type ForumPostMediaRejection,
} from '@api/modules/forum/infrastructure';
import { syncDocumentMediaReferences } from '../sync-document-media-references';

const scope = (postId: string) => ({
  targetType: 'ForumPost',
  targetId: postId,
  purpose: FORUM_POST_MEDIA_PURPOSE,
});

@Injectable()
export class ForumPostMediaAdapter implements ForumPostMedia {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MEDIA_ATTACHMENT_POLICY)
    private readonly policy: MediaAttachmentPolicy,
    @Inject(MEDIA_REFERENCED_LINKS)
    private readonly links: MediaReferencedLinks,
    @Inject(MEDIA_PUBLICATION_EVIDENCE)
    private readonly evidence: MediaPublicationEvidenceReader,
  ) {}

  async owners(
    mediaIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const rows = await Promise.all(
      [...new Set(mediaIds)].map(async (mediaId) => ({
        mediaId,
        ownerId: (await this.evidence.findById(mediaId))?.ownerId,
      })),
    );
    return new Map(
      rows.flatMap(({ mediaId, ownerId }) =>
        ownerId ? [[mediaId, ownerId] as const] : [],
      ),
    );
  }

  async activeMediaIds(postId: string): Promise<string[]> {
    const rows = await this.prisma.mediaReference.findMany({
      where: { ...scope(postId), removedAt: null },
      select: { mediaId: true },
    });
    return rows.map(({ mediaId }) => mediaId);
  }

  async rejectedForActor(
    actorId: string,
    mediaIds: readonly string[],
  ): Promise<readonly ForumPostMediaRejection[]> {
    return (await this.policy.evaluate(actorId, mediaIds)).rejected;
  }

  async files(
    actorId: string,
    mediaIds: readonly string[],
  ): Promise<
    ReadonlyArray<{ mediaId: string; extension: string; size: number }>
  > {
    return (await this.policy.evaluate(actorId, mediaIds)).files ?? [];
  }

  sync(
    transaction: TransactionClient,
    postId: string,
    actorId: string,
    mediaIds: readonly string[],
  ): Promise<void> {
    return syncDocumentMediaReferences(
      transaction,
      scope(postId),
      actorId,
      mediaIds,
    );
  }

  async attachments(
    postId: string,
    files: Readonly<{
      inline: readonly string[];
      attached: readonly string[];
    }>,
    viewerId: string | null,
  ): Promise<readonly ForumPostAttachment[]> {
    const mediaIds = [...new Set([...files.inline, ...files.attached])];
    const links = await this.links.describe({
      ...scope(postId),
      mediaIds,
      subjectId: viewerId ?? 'guest',
    });
    const byId = new Map(links.map((link) => [link.mediaId, link]));
    return mediaIds.flatMap((mediaId) => {
      const link = byId.get(mediaId);
      if (!link) return [];
      const inline = files.inline.includes(mediaId);
      return [
        {
          mediaId,
          filename: link.filename,
          mimeType: link.mimeType,
          extension: link.extension,
          size: link.size,
          checksumSha256: link.checksumSha256,
          checksumMd5: link.checksumMd5,
          attached: files.attached.includes(mediaId),
          // A picture placed in the text is shown to everyone who reads it;
          // a picture attached as a file shows only its reduced copy.
          previewUrl: !link.isImage
            ? null
            : inline
              ? link.originalUrl
              : link.thumbnailUrl,
          downloadUrl: viewerId ? link.originalUrl : null,
        },
      ];
    });
  }
}
