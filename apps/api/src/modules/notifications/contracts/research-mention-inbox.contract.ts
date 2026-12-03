export type ResearchMentionInboxEntry = Readonly<{
  id: string;
  pageId: string;
  factId: string;
  sourceRevisionId: string;
  actorId: string;
  occurredAt: Date;
  readAt: Date | null;
}>;

export interface ResearchMentionInbox {
  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchMentionInboxEntry[]>;
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const RESEARCH_MENTION_INBOX = Symbol('RESEARCH_MENTION_INBOX');
