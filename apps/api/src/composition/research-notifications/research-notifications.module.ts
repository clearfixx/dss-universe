import { Module } from '@nestjs/common';
import { ResearchLabModule } from '@api/modules/research-lab';
import {
  ResearchReviewInboxModule,
  ResearchSubscriptionInboxModule,
} from '@api/modules/notifications';
import { ResearchSubscriptionFeedService } from './research-subscription-feed.service';
import { ResearchSubscriptionFeedResolver } from './research-subscription-feed.resolver';
import { ResearchReviewFeedService } from './research-review-feed.service';
import { ResearchReviewFeedResolver } from './research-review-feed.resolver';

@Module({
  imports: [
    ResearchLabModule,
    ResearchSubscriptionInboxModule,
    ResearchReviewInboxModule,
  ],
  providers: [
    ResearchSubscriptionFeedService,
    ResearchSubscriptionFeedResolver,
    ResearchReviewFeedService,
    ResearchReviewFeedResolver,
  ],
})
export class ResearchNotificationsModule {}
