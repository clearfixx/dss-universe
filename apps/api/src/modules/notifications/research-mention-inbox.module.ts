import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { RESEARCH_MENTION_INBOX } from './contracts/research-mention-inbox.contract';
import { PrismaResearchMentionInbox } from './infrastructure/prisma-research-mention-inbox';

@Module({
  imports: [PrismaModule],
  providers: [
    PrismaResearchMentionInbox,
    {
      provide: RESEARCH_MENTION_INBOX,
      useExisting: PrismaResearchMentionInbox,
    },
  ],
  exports: [RESEARCH_MENTION_INBOX],
})
export class ResearchMentionInboxModule {}
