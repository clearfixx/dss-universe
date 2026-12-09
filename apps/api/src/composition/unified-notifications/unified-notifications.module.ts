/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Unified Notifications Composition
 * 📄 File: apps/api/src/composition/unified-notifications/unified-notifications.module.ts
 *
 * 🎯 Purpose:
 * Connects the recipient inbox with Forum and Research Lab visibility owners.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { ForumFactsModule } from '@api/modules/forum';
import { UnifiedInboxSourceModule } from '@api/modules/notifications';
import { ResearchLabModule } from '@api/modules/research-lab';
import { InteractionsModule } from '@api/modules/interactions';
import { ReputationModule } from '@api/modules/reputation';
import { NewsModule } from '@api/modules/news';
import { CommunicationsModule } from '@api/modules/communications';
import { UnifiedNotificationFeedResolver } from './unified-notification-feed.resolver';
import { UnifiedNotificationFeedService } from './unified-notification-feed.service';

@Module({
  imports: [
    ForumFactsModule,
    ResearchLabModule,
    InteractionsModule,
    ReputationModule,
    NewsModule,
    CommunicationsModule,
    UnifiedInboxSourceModule,
  ],
  providers: [UnifiedNotificationFeedService, UnifiedNotificationFeedResolver],
})
export class UnifiedNotificationsModule {}
