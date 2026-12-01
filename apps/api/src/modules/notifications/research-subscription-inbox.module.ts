import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { RESEARCH_SUBSCRIPTION_INBOX } from './contracts/research-subscription-inbox.contract';
import { PrismaResearchSubscriptionInbox } from './infrastructure/prisma-research-subscription-inbox';

@Module({
  imports: [PrismaModule],
  providers: [
    PrismaResearchSubscriptionInbox,
    {
      provide: RESEARCH_SUBSCRIPTION_INBOX,
      useExisting: PrismaResearchSubscriptionInbox,
    },
  ],
  exports: [RESEARCH_SUBSCRIPTION_INBOX],
})
export class ResearchSubscriptionInboxModule {}
