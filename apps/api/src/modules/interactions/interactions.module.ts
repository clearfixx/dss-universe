/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Interaction Platform
 * 📄 File: apps/api/src/modules/interactions/interactions.module.ts
 *
 * 🎯 Purpose:
 * Wires the canonical interaction target registry and policy boundary.
 *
 * 🧠 Responsibilities:
 * • assembles local interaction commands, policies, persistence and presentation;
 * • publishes only scalar comment counts and policy registration capability.
 *
 * 🏗️ Architecture:
 * Feature assembly; atomic root writers use the separate infrastructure-only entry.
 *
 * ⚠️ Important:
 * Keep broad command services private and preserve the two integration tokens.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { Module } from '@nestjs/common';

import { AuditModule } from '@api/core/audit';
import { PrismaModule } from '@api/core/database';
import { EventsModule } from '@api/core/events';
import { UsersModule } from '@api/modules/users';

import { BookmarksService } from './application/services/bookmarks.service';
import { CommentDraftsService } from './application/services/comment-drafts.service';
import { CommentInteractionPolicy } from './application/services/comment-interaction.policy';
import { CommentsService } from './application/services/comments.service';
import { InteractionPolicyRegistryService } from './application/services/interaction-policy-registry.service';
import { InteractionPolicyRegistrationsService } from './application/services/interaction-policy-registrations.service';
import { INTERACTION_POLICY_REGISTRATIONS } from './contracts/interaction-policy-registrations.contract';
import { COMMENT_COUNT_READER } from './contracts/comment-count-reader.contract';
import { COMMENT_MENTION_VISIBILITY } from './contracts/comment-mention-visibility.contract';
import { CommentMentionVisibilityService } from './infrastructure/repositories/prisma-comment-mention-visibility';
import { PrismaCommentCountReader } from './infrastructure/repositories/prisma-comment-count.reader';
import { PrismaInteractionTargetWriter } from './infrastructure/repositories/prisma-interaction-target.writer';
import { InteractionTargetsService } from './application/services/interaction-targets.service';
import { ModerationService } from './application/services/moderation.service';
import { ReactionsService } from './application/services/reactions.service';
import { AudienceEngagementService } from './application/services/audience-engagement.service';
import { AUDIENCE_ENGAGEMENT_REPOSITORY } from './domain/repositories/audience-engagement.repository.interface';
import { BOOKMARKS_REPOSITORY } from './domain/repositories/bookmarks.repository.interface';
import { COMMENT_DRAFTS_REPOSITORY } from './domain/repositories/comment-drafts.repository.interface';
import { COMMENTS_REPOSITORY } from './domain/repositories/comments.repository.interface';
import { INTERACTION_TARGETS_REPOSITORY } from './domain/repositories/interaction-targets.repository.interface';
import { REACTIONS_REPOSITORY } from './domain/repositories/reactions.repository.interface';
import { MODERATION_REPOSITORY } from './domain/repositories/moderation.repository.interface';
import { PrismaBookmarksRepository } from './infrastructure/repositories/prisma-bookmarks.repository';
import { PrismaCommentDraftsRepository } from './infrastructure/repositories/prisma-comment-drafts.repository';
import { PrismaCommentsRepository } from './infrastructure/repositories/prisma-comments.repository';
import { PrismaInteractionTargetsRepository } from './infrastructure/repositories/prisma-interaction-targets.repository';
import { PrismaModerationRepository } from './infrastructure/repositories/prisma-moderation.repository';
import { PrismaReactionsRepository } from './infrastructure/repositories/prisma-reactions.repository';
import { PrismaAudienceEngagementRepository } from './infrastructure/repositories/prisma-audience-engagement.repository';
import { AudienceEngagementResolver } from './presentation/graphql/resolvers/audience-engagement.resolver';
import { BookmarksResolver } from './presentation/graphql/resolvers/bookmarks.resolver';
import { CommentDraftsResolver } from './presentation/graphql/resolvers/comment-drafts.resolver';
import { CommentsResolver } from './presentation/graphql/resolvers/comments.resolver';
import { InteractionTargetsResolver } from './presentation/graphql/resolvers/interaction-targets.resolver';
import { ModerationResolver } from './presentation/graphql/resolvers/moderation.resolver';
import { ReactionsResolver } from './presentation/graphql/resolvers/reactions.resolver';
import { PollsService } from './application/services/polls.service';
import { POLLS_REPOSITORY } from './domain/repositories/polls.repository.interface';
import { PrismaPollsRepository } from './infrastructure/repositories/prisma-polls.repository';
import { PollsResolver } from './presentation/graphql/resolvers/polls.resolver';
import { POLL_COMMANDS } from './contracts/poll-commands.contract';

@Module({
  imports: [PrismaModule, AuditModule, EventsModule, UsersModule],
  providers: [
    { provide: COMMENT_COUNT_READER, useClass: PrismaCommentCountReader },
    CommentMentionVisibilityService,
    {
      provide: COMMENT_MENTION_VISIBILITY,
      useExisting: CommentMentionVisibilityService,
    },
    InteractionPolicyRegistryService,
    InteractionPolicyRegistrationsService,
    {
      provide: INTERACTION_POLICY_REGISTRATIONS,
      useExisting: InteractionPolicyRegistrationsService,
    },
    PrismaInteractionTargetWriter,
    InteractionTargetsService,
    InteractionTargetsResolver,
    BookmarksService,
    BookmarksResolver,
    CommentDraftsService,
    CommentInteractionPolicy,
    CommentDraftsResolver,
    CommentsService,
    CommentsResolver,
    ReactionsService,
    ReactionsResolver,
    PollsService,
    PollsResolver,
    { provide: POLL_COMMANDS, useExisting: PollsService },
    { provide: POLLS_REPOSITORY, useClass: PrismaPollsRepository },
    AudienceEngagementService,
    AudienceEngagementResolver,
    ModerationService,
    ModerationResolver,
    {
      provide: AUDIENCE_ENGAGEMENT_REPOSITORY,
      useClass: PrismaAudienceEngagementRepository,
    },
    {
      provide: BOOKMARKS_REPOSITORY,
      useClass: PrismaBookmarksRepository,
    },
    {
      provide: INTERACTION_TARGETS_REPOSITORY,
      useClass: PrismaInteractionTargetsRepository,
    },
    {
      provide: COMMENTS_REPOSITORY,
      useClass: PrismaCommentsRepository,
    },
    {
      provide: COMMENT_DRAFTS_REPOSITORY,
      useClass: PrismaCommentDraftsRepository,
    },
    {
      provide: REACTIONS_REPOSITORY,
      useClass: PrismaReactionsRepository,
    },
    {
      provide: MODERATION_REPOSITORY,
      useClass: PrismaModerationRepository,
    },
  ],
  exports: [
    COMMENT_COUNT_READER,
    COMMENT_MENTION_VISIBILITY,
    INTERACTION_POLICY_REGISTRATIONS,
    POLL_COMMANDS,
  ],
})
export class InteractionsModule {}

/**
 * One registry, many worlds, zero polymorphic-FK folklore.
 */
