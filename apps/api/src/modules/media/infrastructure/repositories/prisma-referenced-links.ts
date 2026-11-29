/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/infrastructure/repositories/prisma-referenced-links.ts
 *
 * 🎯 Purpose:
 * Reads READY files with an active reference and signs links to them.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import { MediaUrlSignerService } from '../../application/services/media-url-signer.service';
import type {
  MediaReferencedLink,
  MediaReferencedLinkQuery,
  MediaReferencedLinks,
} from '../../contracts/referenced-links.contract';

/** Long enough to read a topic and still press "download". */
export const REFERENCED_LINK_TTL_SECONDS = 60 * 60;
const THUMBNAIL_VARIANT = 'content-640';

@Injectable()
export class PrismaReferencedLinks implements MediaReferencedLinks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly signer: MediaUrlSignerService,
  ) {}

  async describe(
    query: MediaReferencedLinkQuery,
  ): Promise<readonly MediaReferencedLink[]> {
    if (query.mediaIds.length === 0) return [];
    const references = await this.prisma.mediaReference.findMany({
      where: {
        targetType: query.targetType,
        targetId: query.targetId,
        purpose: query.purpose,
        removedAt: null,
        mediaId: { in: [...query.mediaIds] },
        media: { status: 'READY', deletedAt: null },
      },
      select: {
        id: true,
        mediaId: true,
        media: {
          select: {
            kind: true,
            originalFilename: true,
            mimeType: true,
            extension: true,
            size: true,
            checksum: true,
            checksumMd5: true,
            variants: { select: { name: true } },
          },
        },
      },
    });
    return references.map(({ id, mediaId, media }) => {
      const link = (variantName: string) => {
        const { token } = this.signer.issue(
          mediaId,
          variantName,
          query.subjectId,
          new Date(),
          { referenceId: id, ttlSeconds: REFERENCED_LINK_TTL_SECONDS },
        );
        return `/api/media/signed/${token}`;
      };
      // Covers both inline pictures and images attached as files.
      const isImage = media.mimeType.startsWith('image/');
      return {
        mediaId,
        filename: media.originalFilename,
        mimeType: media.mimeType,
        extension: media.extension,
        size: media.size,
        checksumSha256: media.checksum,
        checksumMd5: media.checksumMd5,
        isImage,
        originalUrl: link('original'),
        thumbnailUrl:
          isImage &&
          media.variants.some(({ name }) => name === THUMBNAIL_VARIANT)
            ? link(THUMBNAIL_VARIANT)
            : null,
      };
    });
  }
}
