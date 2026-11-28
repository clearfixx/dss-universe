/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/mention-inbox.module.ts
 *
 * 🎯 Purpose:
 * Publishes the mention inbox without exposing the preference providers.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { MENTION_INBOX } from './contracts/mention-inbox.contract';
import { MENTION_INBOX_WRITER } from './infrastructure/mention-inbox-writer.port';
import { PrismaMentionInbox } from './infrastructure/prisma-mention-inbox';

@Module({
  imports: [PrismaModule],
  providers: [
    PrismaMentionInbox,
    { provide: MENTION_INBOX, useExisting: PrismaMentionInbox },
    { provide: MENTION_INBOX_WRITER, useExisting: PrismaMentionInbox },
  ],
  exports: [MENTION_INBOX, MENTION_INBOX_WRITER],
})
export class MentionInboxModule {}
