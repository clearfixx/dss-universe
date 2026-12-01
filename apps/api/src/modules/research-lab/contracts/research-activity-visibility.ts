/** Current Research Lab publication evidence for Activity feed authorization. */
export type ResearchActivityPublicationRef = Readonly<{
  pageId: string;
  factId: string;
}>;

export interface ResearchActivityVisibility {
  visiblePublications(
    viewerId: string | null,
    references: readonly ResearchActivityPublicationRef[],
  ): Promise<ReadonlySet<string>>;
}

export const RESEARCH_ACTIVITY_VISIBILITY = Symbol(
  'RESEARCH_ACTIVITY_VISIBILITY',
);
