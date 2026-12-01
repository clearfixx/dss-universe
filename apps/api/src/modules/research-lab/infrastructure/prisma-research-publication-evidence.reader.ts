import { Injectable } from '@nestjs/common';
import type { TransactionClient } from '@api/core/database';

/** Research Lab-owned immutable publication evidence for qualified consumers. */
@Injectable()
export class PrismaResearchPublicationEvidenceReader {
  async read(transaction: TransactionClient, factId: string) {
    const current = await transaction.researchPublicationFact.findUnique({
      where: { id: factId },
      select: {
        id: true,
        pageId: true,
        revisionId: true,
        sourceRevisionId: true,
        sequence: true,
        generation: true,
        action: true,
        cause: true,
        actorId: true,
        occurredAt: true,
        sourceRevision: { select: { authorId: true } },
      },
    });
    if (!current) return null;
    const scope = {
      pageId: current.pageId,
      sourceRevisionId: current.sourceRevisionId,
    };
    const qualifying = await transaction.researchPublicationFact.findFirst({
      where: { ...scope, action: 'QUALIFY', cause: 'PUBLISHED' },
      orderBy: { sequence: 'asc' },
      select: {
        id: true,
        sequence: true,
        generation: true,
        cause: true,
        revisionId: true,
        actorId: true,
        occurredAt: true,
      },
    });
    if (!qualifying) return { current, qualifying: null, withdrawal: null };
    const withdrawal = await transaction.researchPublicationFact.findFirst({
      where: {
        ...scope,
        action: 'WITHDRAW',
        sequence: { gt: qualifying.sequence },
      },
      orderBy: { sequence: 'asc' },
      select: {
        id: true,
        sequence: true,
        generation: true,
        cause: true,
        revisionId: true,
        actorId: true,
        occurredAt: true,
      },
    });
    return { current, qualifying, withdrawal };
  }
}
