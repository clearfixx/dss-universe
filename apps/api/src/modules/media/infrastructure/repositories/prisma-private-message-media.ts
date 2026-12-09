/**
 * ===============================================================
 * DSS Universe
 * Module: Media private-message persistence
 * Purpose: Keeps READY attachment references tied to immutable message IDs.
 * Boundary: Returns metadata only; Communications checks participants before reads.
 * ===============================================================
 */
import { BadRequestException, Injectable } from '@nestjs/common';
import type { TransactionClient } from '@api/core/database';
import { PrismaService } from '@api/core/database';
import type {
  PrivateMessageMedia,
  PrivateMessageMediaReferences,
} from '../../contracts/private-message-media.contract';

const TARGET_TYPE = 'PrivateMessage';
const PURPOSE = 'message-attachment';

@Injectable()
export class PrismaPrivateMessageMedia implements PrivateMessageMediaReferences {
  constructor(private readonly prisma: PrismaService) {}

  async attach(
    transactionHandle: unknown,
    actorId: string,
    messageId: string,
    mediaIds: readonly string[],
  ): Promise<void> {
    const transaction = transactionHandle as TransactionClient;
    const ids = [...new Set(mediaIds)];
    if (!ids.length) return;
    const files = await transaction.media.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        ownerId: true,
        visibility: true,
        status: true,
        deletedAt: true,
      },
    });
    if (
      files.length !== ids.length ||
      files.some(
        (file) =>
          file.status !== 'READY' ||
          file.deletedAt !== null ||
          (file.ownerId !== actorId && file.visibility !== 'PUBLIC'),
      )
    )
      throw new BadRequestException('Message attachment is unavailable.');
    await transaction.mediaReference.createMany({
      data: ids.map((mediaId) => ({
        mediaId,
        targetType: TARGET_TYPE,
        targetId: messageId,
        purpose: PURPOSE,
        createdBy: actorId,
      })),
    });
  }

  async describe(
    messageIds: readonly string[],
  ): Promise<readonly PrivateMessageMedia[]> {
    if (!messageIds.length) return [];
    const rows = await this.prisma.mediaReference.findMany({
      where: {
        targetType: TARGET_TYPE,
        targetId: { in: [...new Set(messageIds)] },
        purpose: PURPOSE,
        removedAt: null,
        media: { status: 'READY', deletedAt: null },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        targetId: true,
        mediaId: true,
        media: {
          select: { originalFilename: true, mimeType: true, size: true },
        },
      },
    });
    return rows.map((row) => ({
      messageId: row.targetId,
      mediaId: row.mediaId,
      filename: row.media.originalFilename,
      mimeType: row.media.mimeType,
      size: row.media.size,
    }));
  }

  async retract(
    transactionHandle: unknown,
    messageIds: readonly string[],
  ): Promise<void> {
    const transaction = transactionHandle as TransactionClient;
    if (!messageIds.length) return;
    await transaction.mediaReference.updateMany({
      where: {
        targetType: TARGET_TYPE,
        targetId: { in: [...new Set(messageIds)] },
        purpose: PURPOSE,
        removedAt: null,
      },
      data: { removedAt: new Date() },
    });
  }
}
