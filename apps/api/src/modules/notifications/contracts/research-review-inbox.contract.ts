export type ResearchReviewInboxEntry = Readonly<{
  id: string;
  pageId: string;
  revisionId: string;
  actorId: string;
  kind: string;
  occurredAt: Date;
  readAt: Date | null;
}>;

export interface ResearchReviewInbox {
  latest(
    recipientId: string,
    limit: number,
  ): Promise<ResearchReviewInboxEntry[]>;
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const RESEARCH_REVIEW_INBOX = Symbol('RESEARCH_REVIEW_INBOX');
