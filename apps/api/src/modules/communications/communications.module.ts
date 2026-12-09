/**
 * ===============================================================
 * DSS Universe
 * Module: Communications assembly
 * Purpose: Wires private conversation policy, persistence and delivery.
 * Boundary: Imports only narrow Users, Moderation and Media owner contracts.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@api/core/authorization';
import { AuditModule } from '@api/core/audit';
import { PrismaModule } from '@api/core/database';
import { EventsModule } from '@api/core/events';
import { UsersModule } from '@api/modules/users';
import { ModerationModule } from '@api/modules/moderation';
import { MediaModule } from '@api/modules/media';
import { PrivateCommunicationsService } from './application/private-communications.service';
import { PRIVATE_CONVERSATIONS_STORE } from './contracts/private-conversations.contract';
import { PrismaPrivateConversations } from './infrastructure/prisma-private-conversations';
import { PrivateCommunicationsResolver } from './presentation/private-communications.resolver';
import { PrivateMessageFilesController } from './presentation/private-message-files.controller';
import { PRIVATE_MESSAGE_VISIBILITY } from './contracts/private-message-visibility.contract';
import { PrismaPrivateMessageVisibility } from './infrastructure/prisma-private-message-visibility';

@Module({
  imports: [
    PrismaModule,
    AuthorizationModule,
    AuditModule,
    EventsModule,
    UsersModule,
    ModerationModule,
    MediaModule,
  ],
  providers: [
    PrivateCommunicationsService,
    {
      provide: PRIVATE_CONVERSATIONS_STORE,
      useClass: PrismaPrivateConversations,
    },
    PrivateCommunicationsResolver,
    {
      provide: PRIVATE_MESSAGE_VISIBILITY,
      useClass: PrismaPrivateMessageVisibility,
    },
  ],
  controllers: [PrivateMessageFilesController],
  exports: [PRIVATE_MESSAGE_VISIBILITY],
})
export class CommunicationsModule {}
