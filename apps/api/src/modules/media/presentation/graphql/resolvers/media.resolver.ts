/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/presentation/graphql/resolvers/media.resolver.ts
 *
 * 🎯 Purpose:
 * Exposes authenticated Media upload-session use cases through GraphQL.
 * Maps private Media access failures at the transport boundary.
 *
 * ⚠️ Important:
 * Binary transfer remains a REST responsibility in the processing package.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { MediaUploadSessionService } from '../../../application/services/media-upload-session.service';
import { InitiateMediaUploadInput } from '../inputs/initiate-media-upload.input';
import { MediaUploadSessionGraphqlMapper } from '../mappers/media-upload-session-graphql.mapper';
import { MediaUploadSessionModel } from '../models/media-upload-session.model';
import { MediaAccessService } from '../../../application/services/media-access.service';
import { mapMediaFailure } from '../../mappers/map-media-failure';
import { MediaAccessModel } from '../models/media-access.model';
import { MediaQuarantineService } from '../../../application/services/media-quarantine.service';
import { MediaQuarantineModel } from '../models/media-quarantine.model';
import { MediaQuarantineGraphqlMapper } from '../mappers/media-quarantine-graphql.mapper';
import { MediaLibraryService } from '../../../application/services/media-library.service';
import { MediaLibraryInput } from '../inputs/media-library.input';
import {
  MediaLibraryConnectionModel,
  MediaLibraryItemModel,
  MediaLibraryMetricsModel,
} from '../models/media-library.model';
import { MediaLibraryGraphqlMapper } from '../mappers/media-library-graphql.mapper';
import { MediaStatus } from '../enums/media-graphql.enums';
import { MediaJobService } from '../../../application/services/media-job.service';

@Resolver()
@UseGuards(JwtAuthGuard)
export class MediaResolver {
  constructor(
    private readonly sessions: MediaUploadSessionService,
    private readonly access: MediaAccessService,
    private readonly quarantine: MediaQuarantineService,
    private readonly library: MediaLibraryService,
    private readonly jobs: MediaJobService,
  ) {}

  @Mutation(() => MediaUploadSessionModel)
  async initiateMediaUpload(
    @AuthUser() user: AuthenticatedUser,
    @Args('input') input: InitiateMediaUploadInput,
  ): Promise<MediaUploadSessionModel> {
    const session = await this.sessions.initiate(user.id, input);
    return MediaUploadSessionGraphqlMapper.toModel(session);
  }

  @Query(() => MediaUploadSessionModel)
  async mediaUploadSession(
    @AuthUser() user: AuthenticatedUser,
    @Args('id') id: string,
  ): Promise<MediaUploadSessionModel> {
    const session = await this.sessions.findOwned(user.id, id);
    return MediaUploadSessionGraphqlMapper.toModel(session);
  }

  @Mutation(() => MediaUploadSessionModel)
  async abortMediaUpload(
    @AuthUser() user: AuthenticatedUser,
    @Args('id') id: string,
  ): Promise<MediaUploadSessionModel> {
    const session = await this.sessions.abort(user.id, id);
    return MediaUploadSessionGraphqlMapper.toModel(session);
  }

  @Query(() => MediaAccessModel)
  async mediaAccessUrl(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
    @Args('variantName') variantName: string,
  ): Promise<MediaAccessModel> {
    try {
      return await this.access.issue(user, mediaId, variantName);
    } catch (failure) {
      throw mapMediaFailure(failure);
    }
  }

  @Query(() => [MediaQuarantineModel])
  async quarantinedMedia(
    @AuthUser() user: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 25 }) limit: number,
  ): Promise<MediaQuarantineModel[]> {
    return (await this.quarantine.list(user, limit)).map((media) =>
      MediaQuarantineGraphqlMapper.toModel(media),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => MediaQuarantineModel)
  async rescanQuarantinedMedia(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ): Promise<MediaQuarantineModel> {
    return MediaQuarantineGraphqlMapper.toModel(
      await this.quarantine.requestRescan(user, mediaId),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => MediaQuarantineModel)
  async rejectQuarantinedMedia(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ): Promise<MediaQuarantineModel> {
    return MediaQuarantineGraphqlMapper.toModel(
      await this.quarantine.reject(user, mediaId),
    );
  }

  @Query(() => MediaLibraryConnectionModel)
  async mediaLibrary(
    @AuthUser() user: AuthenticatedUser,
    @Args('input', { nullable: true }) input?: MediaLibraryInput,
  ): Promise<MediaLibraryConnectionModel> {
    const result = await this.library.browse(user, input);
    return {
      items: result.items.map((media) =>
        MediaLibraryGraphqlMapper.toItem(media),
      ),
      pageInfo: {
        hasNextPage: result.hasNextPage,
        endCursor: result.endCursor,
      },
    };
  }

  @Query(() => MediaLibraryConnectionModel)
  async editorMedia(
    @AuthUser() user: AuthenticatedUser,
    @Args('input', { nullable: true }) input?: MediaLibraryInput,
  ): Promise<MediaLibraryConnectionModel> {
    const result = await this.library.browseOwnReady(user, {
      first: input?.first,
      after: input?.after,
      search: input?.search,
      kind: input?.kind,
      visibility: input?.visibility,
    });
    return {
      items: result.items.map((media) =>
        MediaLibraryGraphqlMapper.toItem(media),
      ),
      pageInfo: {
        hasNextPage: result.hasNextPage,
        endCursor: result.endCursor,
      },
    };
  }

  @Query(() => MediaStatus)
  editorMediaStatus(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ): Promise<MediaStatus> {
    return this.library.ownStatus(user, mediaId);
  }

  @Query(() => MediaLibraryMetricsModel)
  mediaLibraryMetrics(
    @AuthUser() user: AuthenticatedUser,
  ): Promise<MediaLibraryMetricsModel> {
    return this.library.metrics(user);
  }

  @RequireAdminOperation()
  @Mutation(() => MediaLibraryItemModel)
  async retryFailedMedia(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ): Promise<MediaLibraryItemModel> {
    return MediaLibraryGraphqlMapper.toItem(
      await this.jobs.retryFailed(user, mediaId),
    );
  }
}
