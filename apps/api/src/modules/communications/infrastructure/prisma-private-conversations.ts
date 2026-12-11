/**
 * ===============================================================
 * DSS Universe
 * Module: Communications persistence
 * Purpose: Stores two-party messages with independent visibility/read cursors.
 * Boundary: Media references and audit/Outbox writes share the source transaction.
 * ===============================================================
 */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@api/core/database';
import { AuditWriterService } from '@api/core/audit';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import {
  PRIVATE_MESSAGE_MEDIA_REFERENCES,
  type PrivateMessageMediaReferences,
} from '@api/modules/media';
import type {
  ConversationCursor,
  PrivateConversationsStore,
  PrivateMessageView,
  PrivateMessageReportView,
} from '../contracts/private-conversations.contract';

type ConversationRow = {
  id: string;
  participantLowId: string;
  participantHighId: string;
  updatedAt: Date;
  lastSequence: number;
  lastReadSequence: number;
  muted: boolean;
  unread: number;
};

@Injectable()
export class PrismaPrivateConversations implements PrivateConversationsStore {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PRIVATE_MESSAGE_MEDIA_REFERENCES)
    private readonly media: PrivateMessageMediaReferences,
    private readonly outbox: OutboxWriterService,
    private readonly audit: AuditWriterService,
  ) {}

  async send(
    senderId: string,
    recipientId: string,
    body: string,
    mediaIds: readonly string[],
  ): Promise<PrivateMessageView> {
    const [participantLowId, participantHighId] = [
      senderId,
      recipientId,
    ].sort();
    const message = await this.prisma.$transaction(async (tx) => {
      const people = await tx.user.findMany({
        where: { id: { in: [senderId, recipientId] }, status: 'ACTIVE' },
        select: { id: true },
      });
      if (people.length !== 2)
        throw new NotFoundException('Messaging recipient is unavailable.');
      const block = await tx.userBlock.findFirst({
        where: {
          deletedAt: null,
          OR: [
            { blockerId: senderId, blockedId: recipientId },
            { blockerId: recipientId, blockedId: senderId },
          ],
        },
        select: { id: true },
      });
      if (block)
        throw new ForbiddenException('Messaging is unavailable for this pair.');
      await tx.privateConversation.createMany({
        data: [{ participantLowId, participantHighId, updatedAt: new Date() }],
        skipDuplicates: true,
      });
      const conversation = await tx.privateConversation.findUniqueOrThrow({
        where: {
          participantLowId_participantHighId: {
            participantLowId,
            participantHighId,
          },
        },
      });
      await tx.privateConversationState.createMany({
        data: [senderId, recipientId].map((userId) => ({
          conversationId: conversation.id,
          userId,
          updatedAt: new Date(),
        })),
        skipDuplicates: true,
      });
      const advanced = await tx.privateConversation.update({
        where: { id: conversation.id },
        data: { lastSequence: { increment: 1 } },
        select: { lastSequence: true },
      });
      const created = await tx.privateMessage.create({
        data: {
          conversationId: conversation.id,
          sequence: advanced.lastSequence,
          senderId,
          body,
        },
      });
      await this.media.attach(tx, senderId, created.id, mediaIds);
      await this.outbox.append(
        tx,
        createEventEnvelope({
          name: 'notifications.private-message.sent.v1',
          version: 1,
          category: 'integration',
          producer: 'dss.api.communications',
          actorId: senderId,
          aggregate: { type: 'PrivateMessage', id: created.id },
          payload: {
            messageId: created.id,
            conversationId: conversation.id,
            senderId,
            recipientId,
            sequence: created.sequence,
          },
        }),
      );
      return created;
    });
    const attachments = await this.media.describe([message.id]);
    return {
      id: message.id,
      conversationId: message.conversationId,
      sequence: message.sequence,
      senderId: message.senderId,
      body: message.body ?? '',
      createdAt: message.createdAt,
      attachments: attachments.map((file) => ({
        mediaId: file.mediaId,
        filename: file.filename,
        mimeType: file.mimeType,
        size: file.size,
      })),
    };
  }

  async list(
    viewerId: string,
    before: ConversationCursor | null,
    limit: number,
  ) {
    const take = Math.min(51, Math.max(1, Math.trunc(limit)));
    const boundary = before
      ? Prisma.sql`AND (conversation."updatedAt", conversation."id") < (${before.at}, ${before.id}::uuid)`
      : Prisma.empty;
    const rows = await this.prisma.$queryRaw<ConversationRow[]>`
      SELECT conversation."id", conversation."participantLowId", conversation."participantHighId",
             conversation."updatedAt", conversation."lastSequence", state."lastReadSequence",
             state."muted",
             (SELECT COUNT(*)::int FROM "private_messages" message
              WHERE message."conversationId" = conversation."id"
                AND message."sequence" > GREATEST(state."lastReadSequence", state."deletedThroughSequence")
                AND message."senderId" <> ${viewerId} AND message."purgedAt" IS NULL) AS "unread"
      FROM "private_conversation_states" state
      JOIN "private_conversations" conversation ON conversation."id" = state."conversationId"
      WHERE state."userId" = ${viewerId}
        AND conversation."lastSequence" > state."deletedThroughSequence"
        ${boundary}
      ORDER BY conversation."updatedAt" DESC, conversation."id" DESC
      LIMIT ${take}
    `;
    return rows.map((row) => ({
      id: row.id,
      otherUserId:
        row.participantLowId === viewerId
          ? row.participantHighId
          : row.participantLowId,
      updatedAt: row.updatedAt,
      lastSequence: row.lastSequence,
      lastReadSequence: row.lastReadSequence,
      muted: row.muted,
      unread: row.unread,
    }));
  }

  async get(viewerId: string, conversationId: string) {
    const state = await this.prisma.privateConversationState.findUnique({
      where: { conversationId_userId: { conversationId, userId: viewerId } },
      include: { conversation: true },
    });
    if (
      !state ||
      state.conversation.lastSequence <= state.deletedThroughSequence
    )
      throw new NotFoundException('Conversation not found.');
    const conversation = state.conversation;
    const unread = await this.prisma.privateMessage.count({
      where: {
        conversationId,
        sequence: {
          gt: Math.max(state.lastReadSequence, state.deletedThroughSequence),
        },
        senderId: { not: viewerId },
        purgedAt: null,
      },
    });
    return {
      id: conversation.id,
      otherUserId:
        conversation.participantLowId === viewerId
          ? conversation.participantHighId
          : conversation.participantLowId,
      updatedAt: conversation.updatedAt,
      lastSequence: conversation.lastSequence,
      lastReadSequence: state.lastReadSequence,
      muted: state.muted,
      unread,
    };
  }

  async messages(
    viewerId: string,
    conversationId: string,
    beforeSequence: number | null,
    limit: number,
  ): Promise<readonly PrivateMessageView[]> {
    const state = await this.state(viewerId, conversationId);
    const take = Math.min(51, Math.max(1, Math.trunc(limit)));
    const messages = await this.prisma.privateMessage.findMany({
      where: {
        conversationId,
        sequence: {
          gt: state.deletedThroughSequence,
          ...(beforeSequence ? { lt: beforeSequence } : {}),
        },
        purgedAt: null,
      },
      orderBy: { sequence: 'desc' },
      take,
    });
    const attachments = await this.media.describe(messages.map(({ id }) => id));
    return messages.map((message) => ({
      id: message.id,
      conversationId,
      sequence: message.sequence,
      senderId: message.senderId,
      body: message.body ?? '',
      createdAt: message.createdAt,
      attachments: attachments
        .filter((file) => file.messageId === message.id)
        .map((file) => ({
          mediaId: file.mediaId,
          filename: file.filename,
          mimeType: file.mimeType,
          size: file.size,
        })),
    }));
  }

  async hide(viewerId: string, conversationId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const state = await tx.privateConversationState.findUnique({
        where: { conversationId_userId: { conversationId, userId: viewerId } },
        select: {
          deletedThroughSequence: true,
          conversation: { select: { lastSequence: true } },
        },
      });
      if (!state) throw new NotFoundException('Conversation not found.');
      await tx.privateConversationState.updateMany({
        where: {
          conversationId,
          userId: viewerId,
          deletedThroughSequence: { lt: state.conversation.lastSequence },
        },
        data: { deletedThroughSequence: state.conversation.lastSequence },
      });
    });
  }

  async markRead(
    viewerId: string,
    conversationId: string,
    throughSequence: number,
  ): Promise<void> {
    const state = await this.state(viewerId, conversationId);
    if (throughSequence > state.conversation.lastSequence)
      throw new BadRequestException(
        'Message cursor is beyond this conversation.',
      );
    await this.prisma.privateConversationState.updateMany({
      where: {
        conversationId,
        userId: viewerId,
        lastReadSequence: { lt: throughSequence },
      },
      data: { lastReadSequence: throughSequence },
    });
  }

  async setMuted(
    viewerId: string,
    conversationId: string,
    muted: boolean,
  ): Promise<void> {
    const result = await this.prisma.privateConversationState.updateMany({
      where: { conversationId, userId: viewerId },
      data: { muted },
    });
    if (!result.count) throw new NotFoundException('Conversation not found.');
  }

  async report(
    viewerId: string,
    messageId: string,
    category: 'SPAM' | 'HARASSMENT' | 'MISINFORMATION' | 'ILLEGAL' | 'OTHER',
    reason: string,
  ): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.privateMessage.findUnique({
        where: { id: messageId },
      });
      if (!message || message.purgedAt || message.senderId === viewerId)
        throw new NotFoundException('Message not found.');
      const state = await tx.privateConversationState.findUnique({
        where: {
          conversationId_userId: {
            conversationId: message.conversationId,
            userId: viewerId,
          },
        },
      });
      if (!state || message.sequence <= state.deletedThroughSequence)
        throw new NotFoundException('Message not found.');
      const existing = await tx.privateMessageReport.findUnique({
        where: { messageId_reporterId: { messageId, reporterId: viewerId } },
        select: { id: true },
      });
      if (existing) return existing.id;
      const report = await tx.privateMessageReport.create({
        data: { messageId, reporterId: viewerId, category, reason },
        select: { id: true },
      });
      await this.audit.append(tx, {
        action: 'communications.message.reported',
        actorType: 'USER',
        actorId: viewerId,
        targetType: 'PrivateMessageReport',
        targetId: report.id,
        metadata: { messageId, category },
      });
      return report.id;
    });
  }

  async canReadAttachment(
    viewerId: string,
    messageId: string,
  ): Promise<boolean> {
    const message = await this.prisma.privateMessage.findUnique({
      where: { id: messageId },
      select: { conversationId: true, sequence: true, purgedAt: true },
    });
    if (!message || message.purgedAt) return false;
    const state = await this.prisma.privateConversationState.findUnique({
      where: {
        conversationId_userId: {
          conversationId: message.conversationId,
          userId: viewerId,
        },
      },
      select: { deletedThroughSequence: true },
    });
    return !!state && message.sequence > state.deletedThroughSequence;
  }

  async reportedMessage(
    staffId: string,
    reportId: string,
  ): Promise<PrivateMessageReportView> {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.privateMessageReport.findUnique({
        where: { id: reportId },
        include: { message: true },
      });
      if (!report)
        throw new NotFoundException('Private message report not found.');
      await this.audit.append(tx, {
        action: 'communications.message.report-content-viewed',
        actorType: 'USER',
        actorId: staffId,
        targetType: 'PrivateMessageReport',
        targetId: reportId,
        metadata: { messageId: report.messageId },
      });
      return {
        id: report.id,
        messageId: report.messageId,
        reporterId: report.reporterId,
        category: report.category,
        reason: report.reason,
        status: report.status,
        senderId: report.message.senderId,
        body: report.message.purgedAt ? null : report.message.body,
        createdAt: report.createdAt,
      };
    });
  }

  async purge(
    staffId: string,
    messageId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const message = await tx.privateMessage.findUnique({
        where: { id: messageId },
        select: { id: true, purgedAt: true },
      });
      if (!message) throw new NotFoundException('Private message not found.');
      if (message.purgedAt) return;
      const held = await tx.privateMessageReport.findFirst({
        where: { messageId, status: 'OPEN' },
        select: { id: true },
      });
      if (held)
        throw new ForbiddenException('This message has an open report.');
      await this.media.retract(tx, [messageId]);
      await tx.privateMessage.update({
        where: { id: messageId },
        data: { body: null, purgedAt: new Date() },
      });
      await this.audit.append(tx, {
        action: 'communications.message.purged',
        actorType: 'USER',
        actorId: staffId,
        targetType: 'PrivateMessage',
        targetId: messageId,
        reason,
      });
    });
  }

  private async state(viewerId: string, conversationId: string) {
    const state = await this.prisma.privateConversationState.findUnique({
      where: { conversationId_userId: { conversationId, userId: viewerId } },
      include: { conversation: { select: { lastSequence: true } } },
    });
    if (!state) throw new NotFoundException('Conversation not found.');
    return state;
  }
}
