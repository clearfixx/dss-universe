/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Mention Notifications Composition
 * 📄 File: apps/api/src/composition/mention-notifications/mention-feed.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL transport of the signed-in member's own mention list.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { UseGuards } from '@nestjs/common';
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
import { MentionFeedService } from './mention-feed.service';

@ObjectType('MentionActor')
class MentionActorModel {
  @Field(() => ID) id!: string;
  @Field() username!: string;
  @Field(() => String, { nullable: true }) displayName!: string | null;
  @Field(() => String, { nullable: true }) avatarUrl!: string | null;
}

@ObjectType('MentionNotification')
class MentionNotificationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) postId!: string;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field(() => Int) postNumber!: number;
  @Field() createdAt!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
  @Field(() => MentionActorModel, { nullable: true })
  actor!: MentionActorModel | null;
}

@ObjectType('MentionNotificationPage')
class MentionNotificationPageModel {
  @Field(() => [MentionNotificationModel])
  items!: MentionNotificationModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) unread!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) totalPages!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class MentionFeedResolver {
  constructor(private readonly feed: MentionFeedService) {}

  @Query(() => MentionNotificationPageModel)
  myMentions(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
  ) {
    return this.feed.page(viewer.id, page);
  }

  @Query(() => Int)
  myUnreadMentionCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markMentionRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.feed.markRead(viewer.id, id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markAllMentionsRead(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.markAllRead(viewer.id);
  }
}
