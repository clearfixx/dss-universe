import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { PrivateMessageVisibility } from '../contracts/private-message-visibility.contract';

@Injectable()
export class PrismaPrivateMessageVisibility implements PrivateMessageVisibility {
  constructor(private readonly prisma: PrismaService) {}

  async visibleMessages(
    viewerId: string,
    messageIds: readonly string[],
  ): Promise<Set<string>> {
    if (!messageIds.length) return new Set();
    const messages = await this.prisma.privateMessage.findMany({
      where: {
        id: { in: [...new Set(messageIds)] },
        purgedAt: null,
        conversation: {
          states: { some: { userId: viewerId } },
        },
      },
      select: {
        id: true,
        sequence: true,
        conversationId: true,
        senderId: true,
      },
    });
    if (!messages.length) return new Set();
    const states = await this.prisma.privateConversationState.findMany({
      where: {
        userId: viewerId,
        conversationId: {
          in: messages.map((message) => message.conversationId),
        },
      },
      select: { conversationId: true, deletedThroughSequence: true },
    });
    const cursors = new Map(
      states.map((state) => [
        state.conversationId,
        state.deletedThroughSequence,
      ]),
    );
    return new Set(
      messages
        .filter(
          (message) =>
            message.senderId !== viewerId &&
            message.sequence >
              (cursors.get(message.conversationId) ?? Number.MAX_SAFE_INTEGER),
        )
        .map((message) => message.id),
    );
  }
}
