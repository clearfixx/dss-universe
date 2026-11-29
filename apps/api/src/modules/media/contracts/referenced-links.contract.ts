/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/contracts/referenced-links.contract.ts
 *
 * 🎯 Purpose:
 * Describes the files an owner's resource references and issues short-lived
 * signed links to them, whatever their library visibility.
 *
 * ⚠️ Important:
 * The caller decides who may see the resource and which links to hand out.
 * A link stops working once the reference is removed.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type MediaReferencedLinkQuery = Readonly<{
  targetType: string;
  targetId: string;
  purpose: string;
  mediaIds: readonly string[];
  /** Who the links are issued to; recorded inside the signed token. */
  subjectId: string;
}>;

export type MediaReferencedLink = Readonly<{
  mediaId: string;
  filename: string;
  mimeType: string;
  extension: string;
  size: number;
  checksumSha256: string;
  checksumMd5: string | null;
  isImage: boolean;
  originalUrl: string;
  /** A reduced copy of an image; null when none was produced. */
  thumbnailUrl: string | null;
}>;

export interface MediaReferencedLinks {
  describe(
    query: MediaReferencedLinkQuery,
  ): Promise<readonly MediaReferencedLink[]>;
}

export const MEDIA_REFERENCED_LINKS = Symbol('MEDIA_REFERENCED_LINKS');
