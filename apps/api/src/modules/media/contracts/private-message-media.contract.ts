/**
 * ===============================================================
 * DSS Universe
 * Module: Media private-message references
 * Purpose: Validates and records private-message attachments in the caller's transaction.
 * Boundary: Conversation membership and byte delivery authorization stay with Communications.
 * ===============================================================
 */

export type PrivateMessageMedia = Readonly<{
  messageId: string;
  mediaId: string;
  filename: string;
  mimeType: string;
  size: number;
}>;

export interface PrivateMessageMediaReferences {
  attach(
    transaction: unknown,
    actorId: string,
    messageId: string,
    mediaIds: readonly string[],
  ): Promise<void>;
  describe(
    messageIds: readonly string[],
  ): Promise<readonly PrivateMessageMedia[]>;
  retract(transaction: unknown, messageIds: readonly string[]): Promise<void>;
}

export const PRIVATE_MESSAGE_MEDIA_REFERENCES = Symbol(
  'PRIVATE_MESSAGE_MEDIA_REFERENCES',
);
