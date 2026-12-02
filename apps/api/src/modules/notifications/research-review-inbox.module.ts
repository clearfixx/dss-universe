import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { RESEARCH_REVIEW_INBOX } from './contracts/research-review-inbox.contract';
import { PrismaResearchReviewInbox } from './infrastructure/prisma-research-review-inbox';

@Module({
  imports: [PrismaModule],
  providers: [
    PrismaResearchReviewInbox,
    { provide: RESEARCH_REVIEW_INBOX, useExisting: PrismaResearchReviewInbox },
  ],
  exports: [RESEARCH_REVIEW_INBOX],
})
export class ResearchReviewInboxModule {}
