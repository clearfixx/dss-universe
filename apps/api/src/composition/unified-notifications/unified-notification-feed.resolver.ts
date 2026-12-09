/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Unified Notifications Composition
 * 📄 File: apps/api/src/composition/unified-notifications/unified-notification-feed.resolver.ts
 *
 * 🎯 Purpose:
 * Owner-only GraphQL transport for the Phase 15 unified notification inbox.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  NOTIFICATION_KINDS,
  type NotificationKind,
} from '@api/modules/notifications';
import { UnifiedNotificationFeedService } from './unified-notification-feed.service';

@ObjectType('UnifiedNotification')
class UnifiedNotificationModel {
  @Field(() => ID) id!: string;
  @Field() kind!: string;
  @Field(() => Date) at!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
  @Field(() => ID, { nullable: true }) postId!: string | null;
  @Field(() => ID, { nullable: true }) commentId!: string | null;
  @Field(() => ID, { nullable: true }) interactionTargetId!: string | null;
  @Field(() => ID, { nullable: true }) reputationEntryId!: string | null;
  @Field(() => ID, { nullable: true }) newsArticleId!: string | null;
  @Field(() => ID, { nullable: true }) newsDecisionId!: string | null;
  @Field(() => ID, { nullable: true }) forumTopicId!: string | null;
  @Field(() => ID, { nullable: true }) privateMessageId!: string | null;
  @Field(() => ID, { nullable: true }) privateConversationId!: string | null;
  @Field(() => ID, { nullable: true }) pageId!: string | null;
  @Field(() => ID, { nullable: true }) revisionId!: string | null;
  @Field(() => ID, { nullable: true }) actorId!: string | null;
  @Field(() => String, { nullable: true }) reviewKind!: string | null;
}

@ObjectType('UnifiedNotificationPage')
class UnifiedNotificationPageModel {
  @Field(() => [UnifiedNotificationModel]) items!: UnifiedNotificationModel[];
  @Field(() => String, { nullable: true }) nextCursor!: string | null;
  @Field(() => Int) unread!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class UnifiedNotificationFeedResolver {
  constructor(private readonly feed: UnifiedNotificationFeedService) {}

  @Query(() => UnifiedNotificationPageModel)
  myNotifications(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('after', { type: () => String, nullable: true }) after: string | null,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.feed.page(viewer.id, after, limit);
  }

  @Query(() => Int)
  myUnreadNotificationCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markNotificationRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('kind') kind: string,
    @Args('id', { type: () => ID }) id: string,
  ) {
    if (!NOTIFICATION_KINDS.some((candidate) => candidate === kind))
      throw new BadRequestException('Invalid notification kind');
    return this.feed.markRead(viewer.id, kind as NotificationKind, id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markAllNotificationsRead(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.markAllRead(viewer.id);
  }
}
