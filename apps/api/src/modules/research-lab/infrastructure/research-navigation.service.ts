import { Inject, Injectable } from '@nestjs/common';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import {
  RESEARCH_LAB_AUTHORITY_DECISIONS,
  type ResearchLabAuthorityDecisions,
} from '../contracts/research-lab-authority.contract';
import { ResearchLabCommandError } from '../domain/errors/research-lab-command.error';

export type NavigationTarget =
  | { categoryId: string }
  | { manualId: string }
  | { collectionId: string }
  | { pageId: string };

@Injectable()
export class ResearchNavigationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESEARCH_LAB_AUTHORITY_DECISIONS)
    private readonly authority: ResearchLabAuthorityDecisions,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
  ) {}

  private async organizer(actorId: string) {
    if (!(await this.authority.canOrganize(actorId, new Date())))
      throw new ResearchLabCommandError(
        'ACCESS_DENIED',
        'Research Lab organization permission required.',
      );
  }

  private async lock(tx: TransactionClient) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(772321668922213832::bigint)`;
  }

  private validLanguage(language: string) {
    if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language))
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Invalid navigation language.',
      );
  }

  private validPosition(position: number) {
    if (!Number.isSafeInteger(position) || position < 0)
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Invalid navigation position.',
      );
  }

  private async parent(
    tx: TransactionClient,
    parentId: string | null,
    language: string,
    childId?: string,
  ) {
    const seen = new Set<string>();
    let id = parentId;
    while (id) {
      if (id === childId || seen.has(id))
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Navigation hierarchy must be acyclic.',
        );
      seen.add(id);
      const row = await tx.researchNavigationNode.findUnique({
        where: { id },
        select: { parentId: true, language: true },
      });
      if (!row || row.language !== language)
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Parent must exist in the same language.',
        );
      id = row.parentId;
    }
  }

  private async target(
    tx: TransactionClient,
    language: string,
    input: NavigationTarget,
  ) {
    const keys = ['categoryId', 'manualId', 'collectionId', 'pageId'] as const;
    const selected = keys.filter(
      (key) => key in input && Boolean(input[key as keyof NavigationTarget]),
    );
    if (selected.length !== 1)
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Exactly one navigation target is required.',
      );
    if ('categoryId' in input) {
      const row = await tx.researchCategory.findUnique({
        where: { id: input.categoryId },
        select: { id: true },
      });
      if (row) return;
    } else if ('manualId' in input) {
      const row = await tx.researchManual.findFirst({
        where: { id: input.manualId, language },
        select: { id: true },
      });
      if (row) return;
    } else if ('collectionId' in input) {
      const row = await tx.researchCollection.findFirst({
        where: { id: input.collectionId, language },
        select: { id: true },
      });
      if (row) return;
    } else if ('pageId' in input) {
      const row = await tx.researchPage.findFirst({
        where: { id: input.pageId, language, state: { not: 'TOMBSTONED' } },
        select: { id: true },
      });
      if (row) return;
    }
    throw new ResearchLabCommandError(
      'INVALID_STATE',
      'Navigation target must exist in the same language.',
    );
  }

  private async record(
    tx: TransactionClient,
    actorId: string,
    id: string,
    action: 'created' | 'moved' | 'removed',
  ) {
    await this.audit.append(tx, {
      action: `research_lab.navigation_${action}`,
      actorType: 'USER',
      actorId,
      targetType: 'ResearchNavigationNode',
      targetId: id,
      metadata: {},
    });
    await this.outbox.append(
      tx,
      createEventEnvelope({
        name: `research-lab.navigation.${action}.v1`,
        version: 1,
        category: 'integration',
        producer: 'dss.api.research-lab',
        actorId,
        aggregate: { type: 'ResearchNavigationNode', id },
        payload: { id },
      }),
    );
  }

  async create(
    actorId: string,
    input: {
      language: string;
      parentId?: string | null;
      position: number;
      target: NavigationTarget;
    },
  ) {
    await this.organizer(actorId);
    this.validLanguage(input.language);
    this.validPosition(input.position);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      await this.parent(tx, input.parentId ?? null, input.language);
      await this.target(tx, input.language, input.target);
      const node = await tx.researchNavigationNode.create({
        data: {
          language: input.language,
          parentId: input.parentId ?? null,
          position: input.position,
          ...input.target,
        },
      });
      await this.record(tx, actorId, node.id, 'created');
      return node;
    });
  }

  async move(
    actorId: string,
    input: {
      id: string;
      expectedParentId: string | null;
      expectedPosition: number;
      parentId: string | null;
      position: number;
    },
  ) {
    await this.organizer(actorId);
    this.validPosition(input.position);
    if (input.expectedParentId === undefined || input.parentId === undefined)
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Explicit parent identities are required.',
      );
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const current = await tx.researchNavigationNode.findUnique({
        where: { id: input.id },
      });
      if (!current)
        throw new ResearchLabCommandError(
          'NOT_FOUND',
          'Navigation node was not found.',
        );
      if (
        current.parentId !== input.expectedParentId ||
        current.position !== input.expectedPosition
      )
        throw new ResearchLabCommandError(
          'REVISION_CONFLICT',
          'Navigation node changed.',
        );
      await this.parent(tx, input.parentId, current.language, input.id);
      const node = await tx.researchNavigationNode.update({
        where: { id: input.id },
        data: { parentId: input.parentId, position: input.position },
      });
      await this.record(tx, actorId, node.id, 'moved');
      return node;
    });
  }

  async remove(
    actorId: string,
    input: {
      id: string;
      expectedParentId: string | null;
      expectedPosition: number;
    },
  ) {
    await this.organizer(actorId);
    this.validPosition(input.expectedPosition);
    if (input.expectedParentId === undefined)
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Explicit parent identity is required.',
      );
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const node = await tx.researchNavigationNode.findUnique({
        where: { id: input.id },
        select: { id: true, parentId: true, position: true },
      });
      if (!node)
        throw new ResearchLabCommandError(
          'NOT_FOUND',
          'Navigation node was not found.',
        );
      if (
        node.parentId !== input.expectedParentId ||
        node.position !== input.expectedPosition
      )
        throw new ResearchLabCommandError(
          'REVISION_CONFLICT',
          'Navigation node changed.',
        );
      if (
        await tx.researchNavigationNode.count({ where: { parentId: input.id } })
      )
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Move or remove child nodes first.',
        );
      await tx.researchNavigationNode.delete({ where: { id: input.id } });
      await this.record(tx, actorId, input.id, 'removed');
      return true;
    });
  }
}
