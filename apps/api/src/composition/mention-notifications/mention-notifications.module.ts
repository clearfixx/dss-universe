/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Mention Notifications Composition
 * 📄 File: apps/api/src/composition/mention-notifications/mention-notifications.module.ts
 *
 * 🎯 Purpose:
 * Binds Forum's mention port to the Notifications inbox and publishes the
 * member-facing mention list.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Global, Module } from '@nestjs/common';
import { AuthModule } from '@api/modules/auth';
import { UsersModule } from '@api/modules/users';
import { ForumFactsModule } from '@api/modules/forum';
import { FORUM_MENTIONS } from '@api/modules/forum/infrastructure';
import { MentionInboxModule } from '@api/modules/notifications';
import { ForumMentionsAdapter } from './infrastructure/forum-mentions.adapter';
import { MentionFeedResolver } from './mention-feed.resolver';
import { MentionFeedService } from './mention-feed.service';

@Global()
@Module({
  imports: [AuthModule, UsersModule, ForumFactsModule, MentionInboxModule],
  providers: [
    MentionFeedService,
    MentionFeedResolver,
    { provide: FORUM_MENTIONS, useClass: ForumMentionsAdapter },
  ],
  exports: [FORUM_MENTIONS],
})
export class MentionNotificationsModule {}
