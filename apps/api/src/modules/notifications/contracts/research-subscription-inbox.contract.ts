export type ResearchSubscriptionInboxEntry = Readonly<{
  id: string;
  pageId: string;
  factId: string;
  occurredAt: Date;
  readAt: Date | null;
}>;

export interface ResearchSubscriptionInbox {
  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchSubscriptionInboxEntry[]>;
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const RESEARCH_SUBSCRIPTION_INBOX = Symbol(
  'RESEARCH_SUBSCRIPTION_INBOX',
);
