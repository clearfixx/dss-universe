/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/domain/repositories/media.repository.interface.ts
 *
 * 🎯 Purpose:
 * Defines the repository contract for media persistence.
 *
 * 🏗️ Architecture:
 * Domain repository contract.
 * Implementations belong to infrastructure.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { MediaEntity } from '../entities/media.entity';
import { CreateMediaInput } from '../types/create-media.input';
import { UpdateMediaInput } from '../types/update-media.input';
import type { MediaVariant } from '../types/media-variant.type';
import type { ReferencedDelivery } from '../types/referenced-delivery.type';
import type { MediaDeliveryCandidate } from '../types/media-delivery-candidate.type';
import type { MediaCleanupCandidate } from '../types/media-cleanup-candidate.type';
import type { MediaLibraryQuery } from '../types/media-library-query.type';
import type { MediaLibraryPage } from '../types/media-library-page.type';
import type { MediaLibraryMetrics } from '../types/media-library-metrics.type';

export const MEDIA_REPOSITORY = Symbol('MEDIA_REPOSITORY');

export interface MediaRepository {
  create(input: CreateMediaInput): Promise<MediaEntity>;
  findById(id: string): Promise<MediaEntity | null>;
  findByOwnerId(ownerId: string): Promise<MediaEntity[]>;
  findQuarantined(limit: number): Promise<MediaEntity[]>;
  browseLibrary(query: MediaLibraryQuery): Promise<MediaLibraryPage>;
  getLibraryMetrics(): Promise<MediaLibraryMetrics>;
  update(id: string, input: UpdateMediaInput): Promise<MediaEntity>;
  softDelete(id: string): Promise<MediaEntity>;
  countActiveReferences(id: string): Promise<number>;
  /** True when an active reference from the given target type exists. */
  hasActiveReferenceFrom(id: string, targetType: string): Promise<boolean>;
  findPublicVariant(
    mediaId: string,
    variantName: string,
  ): Promise<MediaVariant | null>;
  findPublicOriginal(mediaId: string): Promise<MediaVariant | null>;
  /** The file or variant behind an active reference to a READY file. */
  findReferencedDelivery(
    referenceId: string,
    mediaId: string,
    variantName: string,
  ): Promise<ReferencedDelivery | null>;
  findDeliveryCandidate(
    mediaId: string,
    variantName: string,
  ): Promise<MediaDeliveryCandidate | null>;
  claimCleanupCandidates(
    olderThan: Date,
    limit: number,
  ): Promise<MediaCleanupCandidate[]>;
  completeCleanup(mediaId: string): Promise<void>;
  recordCleanupFailure(mediaId: string, reason: string): Promise<void>;
  recordQuarantineRescan(mediaId: string, actorId: string): Promise<void>;
  claimFailedRetry(
    mediaId: string,
    actorId: string,
  ): Promise<MediaEntity | null>;
  recordFailedRetryQueueFailure(
    mediaId: string,
    actorId: string,
    reason: string,
  ): Promise<void>;
  rejectQuarantined(
    mediaId: string,
    actorId: string,
  ): Promise<MediaEntity | null>;
}
