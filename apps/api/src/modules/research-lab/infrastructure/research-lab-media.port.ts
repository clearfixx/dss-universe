import type { TransactionClient } from '@api/core/database';

export const RESEARCH_LAB_MEDIA = Symbol('RESEARCH_LAB_MEDIA');
export const RESEARCH_DRAFT_MEDIA_PURPOSE = 'research-lab.draft';
export const RESEARCH_REVISION_MEDIA_PURPOSE = 'research-lab.revision';

export interface ResearchLabMedia {
  openRevision(
    revisionId: string,
    mediaId: string,
  ): Promise<Readonly<{
    content: Buffer;
    mimeType: string;
    checksum: string;
    filename: string;
  }> | null>;
  rejectedCount(actorId: string, mediaIds: readonly string[]): Promise<number>;
  syncDraft(
    transaction: TransactionClient,
    draftId: string,
    actorId: string,
    mediaIds: readonly string[],
  ): Promise<void>;
  syncRevision(
    transaction: TransactionClient,
    revisionId: string,
    actorId: string,
    mediaIds: readonly string[],
  ): Promise<void>;
  releaseRevision(
    transaction: TransactionClient,
    revisionId: string,
  ): Promise<void>;
  releasePage(
    transaction: TransactionClient,
    revisionIds: readonly string[],
    draftIds: readonly string[],
  ): Promise<void>;
}
