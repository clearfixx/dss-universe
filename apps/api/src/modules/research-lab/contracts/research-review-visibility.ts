export type ResearchReviewRef = Readonly<{
  pageId: string;
  revisionId: string;
}>;

export interface ResearchReviewVisibility {
  visibleDecisions(
    viewerId: string,
    references: readonly ResearchReviewRef[],
  ): Promise<ReadonlySet<string>>;
}

export const RESEARCH_REVIEW_VISIBILITY = Symbol('RESEARCH_REVIEW_VISIBILITY');
