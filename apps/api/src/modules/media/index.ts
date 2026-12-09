/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/index.ts
 *
 * 🎯 Purpose:
 * Publishes module assembly and narrow owned asset, eligibility and public metadata contracts.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export { MediaModule } from './media.module';
export {
  PRIVATE_MESSAGE_MEDIA_REFERENCES,
  type PrivateMessageMediaReferences,
  type PrivateMessageMedia,
} from './contracts/private-message-media.contract';
export {
  MEDIA_LIBRARY_PERSISTENCE,
  type MediaLibraryPersistence,
} from './contracts/media-library-persistence.port';
export {
  MEDIA_PUBLIC_ATTACHMENT_READER,
  type MediaPublicAttachmentReader,
  type MediaPublicAttachment,
  type MediaPublicAttachmentQuery,
} from './contracts/public-attachment-reader.contract';
export {
  MEDIA_IMAGE_ELIGIBILITY,
  type MediaImageEligibility,
} from './contracts/media-image-eligibility.contract';
export {
  MEDIA_PROFILE_ASSET_COMMANDS,
  type MediaProfileAssetCommands,
} from './contracts/profile-asset-commands.contract';
export {
  PROFILE_ASSET_TRANSACTION,
  type ProfileAssetTransaction,
  type ProfileAssetAssignment,
  type ProfileAssetSlot,
} from './contracts/profile-asset-transaction.port';
export {
  MEDIA_PUBLICATION_EVIDENCE,
  type MediaPublicationEvidenceReader,
  type MediaPublicationEvidence,
} from './contracts/media-publication-evidence.contract';
export {
  MEDIA_ATTACHMENT_POLICY,
  type MediaAttachmentPolicy,
  type MediaAttachmentDecision,
  type MediaAttachmentRejection,
} from './contracts/media-attachment-policy.contract';
export {
  MEDIA_APPEAL_SCREENSHOTS,
  type MediaAppealScreenshots,
} from './contracts/appeal-screenshots.contract';
export {
  MEDIA_REFERENCED_LINKS,
  type MediaReferencedLinks,
  type MediaReferencedLink,
  type MediaReferencedLinkQuery,
} from './contracts/referenced-links.contract';
export {
  MEDIA_REFERENCED_FILES,
  type MediaReferencedFiles,
  type MediaReferencedFile,
} from './contracts/referenced-files.contract';
