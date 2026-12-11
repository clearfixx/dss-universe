/**
 * ===============================================================
 * DSS Universe
 * Module: Communications contract
 * Purpose: Defines owner-scoped conversations, immutable messages and reports.
 * Boundary: No storage keys, raw private files or moderation reasons leave the owner.
 * ===============================================================
 */
export type PrivateMessageAttachment = Readonly<{
  mediaId: string;
  filename: string;
  mimeType: string;
  size: number;
}>;

export type PrivateMessageView = Readonly<{
  id: string;
  conversationId: string;
  sequence: number;
  senderId: string;
  body: string;
  createdAt: Date;
  attachments: readonly PrivateMessageAttachment[];
}>;

export type PrivateConversationView = Readonly<{
  id: string;
  otherUserId: string;
  updatedAt: Date;
  lastSequence: number;
  lastReadSequence: number;
  muted: boolean;
  unread: number;
}>;

export type ConversationCursor = Readonly<{ at: Date; id: string }>;

export type PrivateMessageReportView = Readonly<{
  id: string;
  messageId: string;
  reporterId: string;
  category: string;
  reason: string;
  status: string;
  senderId: string;
  body: string | null;
  createdAt: Date;
}>;

export interface PrivateConversationsStore {
  send(
    senderId: string,
    recipientId: string,
    body: string,
    mediaIds: readonly string[],
  ): Promise<PrivateMessageView>;
  list(
    viewerId: string,
    before: ConversationCursor | null,
    limit: number,
  ): Promise<readonly PrivateConversationView[]>;
  get(
    viewerId: string,
    conversationId: string,
  ): Promise<PrivateConversationView>;
  messages(
    viewerId: string,
    conversationId: string,
    beforeSequence: number | null,
    limit: number,
  ): Promise<readonly PrivateMessageView[]>;
  hide(viewerId: string, conversationId: string): Promise<void>;
  markRead(
    viewerId: string,
    conversationId: string,
    throughSequence: number,
  ): Promise<void>;
  setMuted(
    viewerId: string,
    conversationId: string,
    muted: boolean,
  ): Promise<void>;
  report(
    viewerId: string,
    messageId: string,
    category: 'SPAM' | 'HARASSMENT' | 'MISINFORMATION' | 'ILLEGAL' | 'OTHER',
    reason: string,
  ): Promise<string>;
  canReadAttachment(viewerId: string, messageId: string): Promise<boolean>;
  reportedMessage(
    staffId: string,
    reportId: string,
  ): Promise<PrivateMessageReportView>;
  purge(staffId: string, messageId: string, reason: string): Promise<void>;
}

export const PRIVATE_CONVERSATIONS_STORE = Symbol(
  'PRIVATE_CONVERSATIONS_STORE',
);
