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
import { ResearchReviewFeedService } from './research-review-feed.service';

@ObjectType('ResearchReviewNotification')
class ResearchReviewNotificationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) pageId!: string;
  @Field(() => ID) revisionId!: string;
  @Field(() => ID) actorId!: string;
  @Field() kind!: string;
  @Field(() => Date) occurredAt!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
}

@ObjectType('ResearchReviewNotificationPage')
class ResearchReviewNotificationPageModel {
  @Field(() => [ResearchReviewNotificationModel])
  items!: ResearchReviewNotificationModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) unread!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchReviewFeedResolver {
  constructor(private readonly feed: ResearchReviewFeedService) {}

  @Query(() => ResearchReviewNotificationPageModel)
  myResearchReviewNotifications(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.feed.page(viewer.id, limit);
  }

  @Query(() => Int)
  myUnreadResearchReviewCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markResearchReviewNotificationRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.feed.markRead(viewer.id, id);
  }
}
