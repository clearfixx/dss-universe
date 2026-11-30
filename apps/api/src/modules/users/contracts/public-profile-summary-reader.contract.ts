export type PublicProfileSummary = Readonly<{
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  avatarMediaId: string | null;
}>;

export interface PublicProfileSummaryReader {
  read(subjectIds: readonly string[]): Promise<readonly PublicProfileSummary[]>;
}

export const PUBLIC_PROFILE_SUMMARY_READER = Symbol(
  'PUBLIC_PROFILE_SUMMARY_READER',
);
