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
import { ResearchMentionFeedService } from './research-mention-feed.service';

@ObjectType('ResearchMentionNotification')
class ResearchMentionNotificationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) pageId!: string;
  @Field(() => ID) sourceRevisionId!: string;
  @Field(() => ID) actorId!: string;
  @Field(() => Date) occurredAt!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
}

@ObjectType('ResearchMentionNotificationPage')
class ResearchMentionNotificationPageModel {
  @Field(() => [ResearchMentionNotificationModel])
  items!: ResearchMentionNotificationModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) unread!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchMentionFeedResolver {
  constructor(private readonly feed: ResearchMentionFeedService) {}

  @Query(() => ResearchMentionNotificationPageModel)
  myResearchMentionNotifications(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.feed.page(viewer.id, limit);
  }

  @Query(() => Int)
  myUnreadResearchMentionCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markResearchMentionNotificationRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.feed.markRead(viewer.id, id);
  }
}
