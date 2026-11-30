import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TransactionClient } from '@api/core/database';
import {
  MEDIA_ATTACHMENT_POLICY,
  MEDIA_REFERENCED_FILES,
  type MediaAttachmentPolicy,
  type MediaReferencedFiles,
} from '@api/modules/media';
import {
  RESEARCH_DRAFT_MEDIA_PURPOSE,
  RESEARCH_REVISION_MEDIA_PURPOSE,
  type ResearchLabMedia,
} from '@api/modules/research-lab/infrastructure/research-lab-media.port';
import { syncDocumentMediaReferences } from '../sync-document-media-references';
import { ResearchLabCommandError } from '@api/modules/research-lab/domain/errors/research-lab-command.error';

@Injectable()
export class ResearchLabMediaAdapter implements ResearchLabMedia {
  constructor(
    @Inject(MEDIA_ATTACHMENT_POLICY)
    private readonly policy: MediaAttachmentPolicy,
    @Inject(MEDIA_REFERENCED_FILES)
    private readonly files: MediaReferencedFiles,
  ) {}

  openRevision(revisionId: string, mediaId: string) {
    return this.files.open({
      targetType: 'ResearchRevision',
      targetId: revisionId,
      purpose: RESEARCH_REVISION_MEDIA_PURPOSE,
      mediaId,
    });
  }

  async rejectedCount(actorId: string, mediaIds: readonly string[]) {
    return (await this.policy.evaluate(actorId, mediaIds)).rejected.length;
  }

  private async guardReady(
    transaction: TransactionClient,
    mediaIds: readonly string[],
  ): Promise<void> {
    for (const mediaId of new Set(mediaIds)) {
      const rows = await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
        UPDATE "media" SET "status" = "status"
        WHERE "id" = ${mediaId} AND "status" = 'READY' AND "deletedAt" IS NULL
        RETURNING "id"
      `);
      if (rows.length !== 1) {
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'A referenced file is no longer ready.',
        );
      }
    }
  }

  async syncDraft(
    transaction: TransactionClient,
    draftId: string,
    actorId: string,
    mediaIds: readonly string[],
  ) {
    await this.guardReady(transaction, mediaIds);
    await syncDocumentMediaReferences(
      transaction,
      {
        targetType: 'ResearchDraft',
        targetId: draftId,
        purpose: RESEARCH_DRAFT_MEDIA_PURPOSE,
      },
      actorId,
      mediaIds,
    );
  }

  async syncRevision(
    transaction: TransactionClient,
    revisionId: string,
    actorId: string,
    mediaIds: readonly string[],
  ) {
    await this.guardReady(transaction, mediaIds);
    await syncDocumentMediaReferences(
      transaction,
      {
        targetType: 'ResearchRevision',
        targetId: revisionId,
        purpose: RESEARCH_REVISION_MEDIA_PURPOSE,
      },
      actorId,
      mediaIds,
    );
  }

  async releaseRevision(transaction: TransactionClient, revisionId: string) {
    await transaction.mediaReference.updateMany({
      where: {
        targetType: 'ResearchRevision',
        targetId: revisionId,
        purpose: RESEARCH_REVISION_MEDIA_PURPOSE,
        removedAt: null,
      },
      data: { removedAt: new Date() },
    });
  }

  async releasePage(
    transaction: TransactionClient,
    revisionIds: readonly string[],
    draftIds: readonly string[],
  ) {
    const scopes = [
      ...(revisionIds.length
        ? [
            {
              targetType: 'ResearchRevision',
              targetId: { in: [...revisionIds] },
              purpose: RESEARCH_REVISION_MEDIA_PURPOSE,
            },
          ]
        : []),
      ...(draftIds.length
        ? [
            {
              targetType: 'ResearchDraft',
              targetId: { in: [...draftIds] },
              purpose: RESEARCH_DRAFT_MEDIA_PURPOSE,
            },
          ]
        : []),
    ];
    if (scopes.length === 0) return;
    await transaction.mediaReference.updateMany({
      where: { OR: scopes, removedAt: null },
      data: { removedAt: new Date() },
    });
  }
}
