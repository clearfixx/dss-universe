/**
 * ===============================================================
 * DSS Universe
 * Module: Communications GraphQL
 * Purpose: Exposes owner-only conversation, message and report operations.
 * Boundary: No other participant's hidden history or raw Media URL is returned.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  Int,
  Mutation,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  PROFILE_DISPLAY_READER,
  type ProfileDisplayReader,
} from '@api/modules/users';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import { PrivateCommunicationsService } from '../application/private-communications.service';

enum PrivateMessageReportCategory {
  SPAM = 'SPAM',
  HARASSMENT = 'HARASSMENT',
  MISINFORMATION = 'MISINFORMATION',
  ILLEGAL = 'ILLEGAL',
  OTHER = 'OTHER',
}
registerEnumType(PrivateMessageReportCategory, {
  name: 'PrivateMessageReportCategory',
});

@ObjectType('PrivateMessageAttachment')
class PrivateMessageAttachmentModel {
  @Field(() => ID) mediaId!: string;
  @Field() filename!: string;
  @Field() mimeType!: string;
  @Field(() => Int) size!: number;
}

@ObjectType('PrivateMessage')
class PrivateMessageModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) conversationId!: string;
  @Field(() => Int) sequence!: number;
  @Field(() => ID) senderId!: string;
  @Field() body!: string;
  @Field(() => Date) createdAt!: Date;
  @Field(() => [PrivateMessageAttachmentModel])
  attachments!: PrivateMessageAttachmentModel[];
}

@ObjectType('PrivateConversation')
class PrivateConversationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) otherUserId!: string;
  @Field() otherUsername!: string;
  @Field(() => Date) updatedAt!: Date;
  @Field(() => Int) lastSequence!: number;
  @Field(() => Int) lastReadSequence!: number;
  @Field() muted!: boolean;
  @Field(() => Int) unread!: number;
}

@ObjectType('PrivateConversationPage')
class PrivateConversationPageModel {
  @Field(() => [PrivateConversationModel]) items!: PrivateConversationModel[];
  @Field(() => String, { nullable: true }) nextCursor!: string | null;
}

@ObjectType('PrivateMessagePage')
class PrivateMessagePageModel {
  @Field(() => [PrivateMessageModel]) items!: PrivateMessageModel[];
  @Field(() => Int, { nullable: true }) nextBeforeSequence!: number | null;
}

@ObjectType('PrivateMessageReportDetail')
class PrivateMessageReportDetailModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) messageId!: string;
  @Field(() => ID) reporterId!: string;
  @Field() category!: string;
  @Field() reason!: string;
  @Field() status!: string;
  @Field(() => ID) senderId!: string;
  @Field(() => String, { nullable: true }) body!: string | null;
  @Field(() => Date) createdAt!: Date;
}

@Resolver(() => PrivateConversationModel)
@UseGuards(JwtAuthGuard)
export class PrivateCommunicationsResolver {
  constructor(
    private readonly communications: PrivateCommunicationsService,
    @Inject(PROFILE_DISPLAY_READER)
    private readonly profiles: ProfileDisplayReader,
  ) {}

  @ResolveField(() => String)
  async otherUsername(@Parent() conversation: PrivateConversationModel) {
    return (
      (await this.profiles.findUsername(conversation.otherUserId)) ??
      'Видалений учасник'
    );
  }

  @Query(() => PrivateMessageReportDetailModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.PrivateMessageReportsView)
  privateMessageReport(
    @AuthUser() staff: AuthenticatedUser,
    @Args('reportId', { type: () => ID }) reportId: string,
  ) {
    return this.communications.reportedMessage(
      staff.id,
      staff.permissions,
      reportId,
    );
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.PrivateMessagesPurge)
  async purgePrivateMessage(
    @AuthUser() staff: AuthenticatedUser,
    @Args('messageId', { type: () => ID }) messageId: string,
    @Args('reason') reason: string,
  ) {
    await this.communications.purge(
      staff.id,
      staff.permissions,
      messageId,
      reason,
    );
    return true;
  }

  @Query(() => PrivateConversationPageModel)
  privateConversations(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('after', { type: () => String, nullable: true }) after: string | null,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.communications.list(viewer.id, after, limit);
  }

  @Query(() => PrivateConversationModel)
  privateConversation(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('conversationId', { type: () => ID }) conversationId: string,
  ) {
    return this.communications.get(viewer.id, conversationId);
  }

  @Query(() => PrivateMessagePageModel)
  privateMessages(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('conversationId', { type: () => ID }) conversationId: string,
    @Args('beforeSequence', { type: () => Int, nullable: true })
    beforeSequence: number | null,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    return this.communications.messages(
      viewer.id,
      conversationId,
      beforeSequence,
      limit,
    );
  }

  @Mutation(() => PrivateMessageModel)
  sendPrivateMessage(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('recipientId', { type: () => ID }) recipientId: string,
    @Args('body') body: string,
    @Args('mediaIds', { type: () => [ID], defaultValue: [] })
    mediaIds: string[],
  ) {
    return this.communications.send(viewer.id, recipientId, body, mediaIds);
  }

  @Mutation(() => Boolean)
  async hidePrivateConversation(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('conversationId', { type: () => ID }) conversationId: string,
  ) {
    await this.communications.hide(viewer.id, conversationId);
    return true;
  }

  @Mutation(() => Boolean)
  async markPrivateConversationRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('conversationId', { type: () => ID }) conversationId: string,
    @Args('throughSequence', { type: () => Int }) throughSequence: number,
  ) {
    await this.communications.markRead(
      viewer.id,
      conversationId,
      throughSequence,
    );
    return true;
  }

  @Mutation(() => Boolean)
  async setPrivateConversationMuted(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('conversationId', { type: () => ID }) conversationId: string,
    @Args('muted', { type: () => Boolean }) muted: boolean,
  ) {
    await this.communications.setMuted(viewer.id, conversationId, muted);
    return true;
  }

  @Mutation(() => ID)
  reportPrivateMessage(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('messageId', { type: () => ID }) messageId: string,
    @Args('category', { type: () => PrivateMessageReportCategory })
    category: PrivateMessageReportCategory,
    @Args('reason') reason: string,
  ) {
    return this.communications.report(viewer.id, messageId, category, reason);
  }
}
