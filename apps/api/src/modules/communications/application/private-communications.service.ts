/**
 * ===============================================================
 * DSS Universe
 * Module: Communications application
 * Purpose: Applies send policy and validates private conversation commands.
 * Boundary: Persistence, blocks, sanctions and Media are narrow owner ports.
 * ===============================================================
 */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Permission } from '@api/core/authorization';
import {
  PRIVATE_CONVERSATIONS_STORE,
  type ConversationCursor,
  type PrivateConversationsStore,
} from '../contracts/private-conversations.contract';
import {
  USER_BLOCK_DECISIONS,
  type UserBlockDecisionReader,
} from '@api/modules/users';
import {
  SANCTION_STATE_READER,
  type SanctionStateReader,
} from '@api/modules/moderation';
import {
  MEDIA_ATTACHMENT_POLICY,
  type MediaAttachmentPolicy,
  MEDIA_REFERENCED_FILES,
  type MediaReferencedFiles,
} from '@api/modules/media';

const MAX_BODY_LENGTH = 20_000;
const MAX_ATTACHMENTS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeCursor(value: string | null): ConversationCursor | null {
  if (!value) return null;
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value))
    throw new BadRequestException('Invalid conversation cursor.');
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 2 ||
      typeof parsed[0] !== 'string' ||
      typeof parsed[1] !== 'string' ||
      !UUID.test(parsed[1])
    )
      throw new Error('Invalid fields');
    const at = new Date(parsed[0]);
    if (!Number.isFinite(at.getTime()) || at.toISOString() !== parsed[0])
      throw new Error('Invalid date');
    return { at, id: parsed[1] };
  } catch {
    throw new BadRequestException('Invalid conversation cursor.');
  }
}

function requireId(value: string): void {
  if (!UUID.test(value)) throw new BadRequestException('Invalid identifier.');
}

@Injectable()
export class PrivateCommunicationsService {
  constructor(
    @Inject(PRIVATE_CONVERSATIONS_STORE)
    private readonly store: PrivateConversationsStore,
    @Inject(USER_BLOCK_DECISIONS)
    private readonly blocks: UserBlockDecisionReader,
    @Inject(SANCTION_STATE_READER)
    private readonly sanctions: SanctionStateReader,
    @Inject(MEDIA_ATTACHMENT_POLICY)
    private readonly media: MediaAttachmentPolicy,
    @Inject(MEDIA_REFERENCED_FILES)
    private readonly files: MediaReferencedFiles,
  ) {}

  async send(
    senderId: string,
    recipientId: string,
    body: string,
    mediaIds: readonly string[],
  ) {
    requireId(recipientId);
    mediaIds.forEach(requireId);
    const text = body.trim();
    const ids = [...new Set(mediaIds)];
    if (
      senderId === recipientId ||
      !recipientId ||
      text.length > MAX_BODY_LENGTH ||
      ids.length > MAX_ATTACHMENTS ||
      (text.length === 0 && ids.length === 0)
    )
      throw new BadRequestException('Invalid private message.');
    if (await this.blocks.isBlocked(senderId, recipientId))
      throw new ForbiddenException('Messaging is unavailable for this pair.');
    if (await this.sanctions.readOnlyUntil(senderId, new Date()))
      throw new ForbiddenException('Your account is read-only.');
    if (ids.length) {
      const decision = await this.media.evaluate(senderId, ids);
      if (decision.rejected.length || decision.attachable.length !== ids.length)
        throw new BadRequestException('Message attachment is unavailable.');
    }
    return this.store.send(senderId, recipientId, text, ids);
  }

  async list(viewerId: string, after: string | null, limit: number) {
    const size = Math.min(
      50,
      Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20),
    );
    const rows = await this.store.list(viewerId, decodeCursor(after), size + 1);
    const items = rows.slice(0, size);
    const last = items.at(-1);
    return {
      items,
      nextCursor:
        rows.length > size && last
          ? Buffer.from(
              JSON.stringify([last.updatedAt.toISOString(), last.id]),
            ).toString('base64url')
          : null,
    };
  }

  get(viewerId: string, conversationId: string) {
    requireId(conversationId);
    return this.store.get(viewerId, conversationId);
  }

  async messages(
    viewerId: string,
    conversationId: string,
    beforeSequence: number | null,
    limit: number,
  ) {
    requireId(conversationId);
    if (
      beforeSequence !== null &&
      (!Number.isSafeInteger(beforeSequence) || beforeSequence <= 0)
    )
      throw new BadRequestException('Invalid message cursor.');
    const size = Math.min(
      50,
      Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20),
    );
    const rows = await this.store.messages(
      viewerId,
      conversationId,
      beforeSequence,
      size + 1,
    );
    const items = rows.slice(0, size);
    return {
      items,
      nextBeforeSequence: rows.length > size ? items.at(-1)!.sequence : null,
    };
  }

  hide(viewerId: string, conversationId: string) {
    requireId(conversationId);
    return this.store.hide(viewerId, conversationId);
  }

  markRead(viewerId: string, conversationId: string, throughSequence: number) {
    requireId(conversationId);
    if (!Number.isSafeInteger(throughSequence) || throughSequence < 0)
      throw new BadRequestException('Invalid message cursor.');
    return this.store.markRead(viewerId, conversationId, throughSequence);
  }

  setMuted(viewerId: string, conversationId: string, muted: boolean) {
    requireId(conversationId);
    return this.store.setMuted(viewerId, conversationId, muted);
  }

  report(
    viewerId: string,
    messageId: string,
    category: Parameters<PrivateConversationsStore['report']>[2],
    reason: string,
  ) {
    requireId(messageId);
    const text = reason.trim();
    if (!text || text.length > 1000)
      throw new BadRequestException('Invalid report reason.');
    return this.store.report(viewerId, messageId, category, text);
  }

  async attachment(viewerId: string, messageId: string, mediaId: string) {
    requireId(messageId);
    requireId(mediaId);
    if (!(await this.store.canReadAttachment(viewerId, messageId)))
      throw new ForbiddenException('Message attachment is unavailable.');
    const file = await this.files.open({
      targetType: 'PrivateMessage',
      targetId: messageId,
      purpose: 'message-attachment',
      mediaId,
    });
    if (!file)
      throw new ForbiddenException('Message attachment is unavailable.');
    return file;
  }

  reportedMessage(
    staffId: string,
    permissions: readonly string[],
    reportId: string,
  ) {
    requireId(reportId);
    if (!permissions.includes(Permission.PrivateMessageReportsView))
      throw new ForbiddenException('Private report access is unavailable.');
    return this.store.reportedMessage(staffId, reportId);
  }

  purge(
    staffId: string,
    permissions: readonly string[],
    messageId: string,
    reason: string,
  ) {
    requireId(messageId);
    const text = reason.trim();
    if (!text || text.length > 1000)
      throw new BadRequestException('Invalid purge reason.');
    if (!permissions.includes(Permission.PrivateMessagesPurge))
      throw new ForbiddenException('Private message purge is unavailable.');
    return this.store.purge(staffId, messageId, text);
  }
}
