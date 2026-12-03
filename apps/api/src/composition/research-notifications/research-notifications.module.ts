import { Module } from '@nestjs/common';
import { ResearchLabModule } from '@api/modules/research-lab';
import {
  ResearchReviewInboxModule,
  ResearchMentionInboxModule,
  ResearchSubscriptionInboxModule,
} from '@api/modules/notifications';
import { ResearchSubscriptionFeedService } from './research-subscription-feed.service';
import { ResearchSubscriptionFeedResolver } from './research-subscription-feed.resolver';
import { ResearchReviewFeedService } from './research-review-feed.service';
import { ResearchReviewFeedResolver } from './research-review-feed.resolver';
import { ResearchMentionFeedService } from './research-mention-feed.service';
import { ResearchMentionFeedResolver } from './research-mention-feed.resolver';

@Module({
  imports: [
    ResearchLabModule,
    ResearchSubscriptionInboxModule,
    ResearchReviewInboxModule,
    ResearchMentionInboxModule,
  ],
  providers: [
    ResearchSubscriptionFeedService,
    ResearchSubscriptionFeedResolver,
    ResearchReviewFeedService,
    ResearchReviewFeedResolver,
    ResearchMentionFeedService,
    ResearchMentionFeedResolver,
  ],
})
export class ResearchNotificationsModule {}
