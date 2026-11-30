import { Inject, Injectable } from '@nestjs/common';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import {
  RESEARCH_LAB_AUTHORITY_DECISIONS,
  type ResearchLabAuthorityDecisions,
} from '../contracts/research-lab-authority.contract';
import { ResearchLabCommandError } from '../domain/errors/research-lab-command.error';
import type { ResearchInternalLinkKind } from '../domain/types/research-lab.type';

export type ResearchInternalLinkInput = Readonly<{
  targetPageId: string;
  type: ResearchInternalLinkKind;
  anchorText: string;
}>;

@Injectable()
export class ResearchInternalLinkService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESEARCH_LAB_AUTHORITY_DECISIONS)
    private readonly authority: ResearchLabAuthorityDecisions,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
  ) {}

  private async requireOrganizer(actorId: string) {
    if (!(await this.authority.canOrganize(actorId, new Date()))) {
      throw new ResearchLabCommandError(
        'ACCESS_DENIED',
        'Research Lab organization permission required.',
      );
    }
  }

  private normalized(links: readonly ResearchInternalLinkInput[]) {
    if (links.length > 100) {
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'A Research Lab page can have at most 100 internal links.',
      );
    }
    const keys = new Set<string>();
    return links.map((link) => {
      const anchorText = link.anchorText.trim();
      if (!anchorText || anchorText.length > 200) {
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Internal link anchor text must contain 1 to 200 characters.',
        );
      }
      const key = `${link.targetPageId}:${link.type}`;
      if (keys.has(key)) {
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Duplicate typed internal link.',
        );
      }
      keys.add(key);
      return { ...link, anchorText };
    });
  }

  private signature(links: readonly ResearchInternalLinkInput[]) {
    return links.map(({ targetPageId, type, anchorText }) => ({
      targetPageId,
      type,
      anchorText,
    }));
  }

  private async lock(tx: TransactionClient, sourcePageId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`research-lab:internal-links:${sourcePageId}`}, 0))`;
  }

  async replace(
    actorId: string,
    sourcePageId: string,
    expected: readonly ResearchInternalLinkInput[],
    requested: readonly ResearchInternalLinkInput[],
  ) {
    await this.requireOrganizer(actorId);
    const links = this.normalized(requested);
    if (links.some(({ targetPageId }) => targetPageId === sourcePageId)) {
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'A Research Lab page cannot link to itself.',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, sourcePageId);
      const source = await tx.researchPage.findFirst({
        where: { id: sourcePageId, state: { not: 'TOMBSTONED' } },
        select: { id: true },
      });
      if (!source) {
        throw new ResearchLabCommandError(
          'NOT_FOUND',
          'Research page not found.',
        );
      }
      const current = await tx.researchInternalLink.findMany({
        where: { sourcePageId },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { targetPageId: true, type: true, anchorText: true },
      });
      if (
        JSON.stringify(this.signature(current)) !==
        JSON.stringify(this.signature(expected))
      ) {
        throw new ResearchLabCommandError(
          'REVISION_CONFLICT',
          'Internal links changed since they were read.',
        );
      }
      const targetIds = [
        ...new Set(links.map(({ targetPageId }) => targetPageId)),
      ];
      const targets = targetIds.length
        ? await tx.researchPage.count({
            where: { id: { in: targetIds }, state: { not: 'TOMBSTONED' } },
          })
        : 0;
      if (targets !== targetIds.length) {
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Every internal link target must be an existing Research Lab page.',
        );
      }
      await tx.researchInternalLink.deleteMany({ where: { sourcePageId } });
      if (links.length) {
        await tx.researchInternalLink.createMany({
          data: links.map((link, position) => ({
            sourcePageId,
            targetPageId: link.targetPageId,
            type: link.type,
            anchorText: link.anchorText,
            position,
          })),
        });
      }
      const metadata = {
        previous: this.signature(current),
        links: this.signature(links),
      };
      await this.audit.append(tx, {
        action: 'research_lab.internal_links_replaced',
        actorType: 'USER',
        actorId,
        targetType: 'ResearchPage',
        targetId: sourcePageId,
        metadata,
      });
      await this.outbox.append(
        tx,
        createEventEnvelope({
          name: 'research-lab.internal-links.replaced.v1',
          version: 1,
          category: 'integration',
          producer: 'dss.api.research-lab',
          actorId,
          aggregate: { type: 'ResearchPage', id: sourcePageId },
          payload: { sourcePageId, links: this.signature(links) },
        }),
      );
      return { sourcePageId, links };
    });
  }
}
