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
import { ResearchSubscriptionFeedService } from './research-subscription-feed.service';

@ObjectType('ResearchSubscriptionNotification')
class ResearchSubscriptionNotificationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) pageId!: string;
  @Field(() => Date) occurredAt!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
}

@ObjectType('ResearchSubscriptionNotificationPage')
class ResearchSubscriptionNotificationPageModel {
  @Field(() => [ResearchSubscriptionNotificationModel])
  items!: ResearchSubscriptionNotificationModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) unread!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchSubscriptionFeedResolver {
  constructor(private readonly feed: ResearchSubscriptionFeedService) {}

  @Query(() => ResearchSubscriptionNotificationPageModel)
  myResearchSubscriptionNotifications(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.feed.page(viewer.id, limit);
  }

  @Query(() => Int)
  myUnreadResearchSubscriptionCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markResearchSubscriptionNotificationRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.feed.markRead(viewer.id, id);
  }
}
