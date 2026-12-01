import { Module } from '@nestjs/common';
import { ResearchLabModule } from '@api/modules/research-lab';
import { ResearchSubscriptionInboxModule } from '@api/modules/notifications';
import { ResearchSubscriptionFeedService } from './research-subscription-feed.service';
import { ResearchSubscriptionFeedResolver } from './research-subscription-feed.resolver';

@Module({
  imports: [ResearchLabModule, ResearchSubscriptionInboxModule],
  providers: [
    ResearchSubscriptionFeedService,
    ResearchSubscriptionFeedResolver,
  ],
})
export class ResearchNotificationsModule {}
