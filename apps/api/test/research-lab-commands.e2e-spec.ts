/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Research Lab RL-1 E2E
 * 📄 File: apps/api/test/research-lab-commands.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Proves private drafts, optimistic writes and serialized review decisions.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import { createEmptyEditorDocument, type EditorDocument } from '@dss/editor';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { OutboxWriterService } from '@api/core/events';
import type { EditorDocumentNormalizer } from '@api/modules/editor';
import type { ResearchLabAuthorityDecisions } from '@api/modules/research-lab';
import { ResearchLabService } from '@api/modules/research-lab/infrastructure/prisma-research-lab-workflow';
import { PrismaResearchPublicationEvidenceReader } from '@api/modules/research-lab/infrastructure';
import { ResearchLabMediaAdapter } from '@api/composition/media-references/infrastructure/research-lab-media.adapter';
import { PrismaMediaAttachmentPolicy } from '@api/modules/media/infrastructure/repositories/prisma-media-attachment-policy';
import { PrismaMediaLibraryOperations } from '@api/modules/media/infrastructure/repositories/prisma-media-library.operations';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Research Lab commands (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let service: ResearchLabService;
  const authenticated = new Set<string>();
  const memberships = new Map<string, string[]>();
  const deniedDocuments = new Set<string>();
  const guardians = new Set<string>();
  const moderators = new Set<string>();
  const document = createEmptyEditorDocument('WIKI');

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    const authority: ResearchLabAuthorityDecisions = {
      canModerate: (id) =>
        Promise.resolve(authenticated.has(id) && moderators.has(id)),
      canOrganize: () => Promise.resolve(false),
      viewerFacts: (subjectId) =>
        Promise.resolve({
          authenticated: !!subjectId && authenticated.has(subjectId),
          groups: memberships.get(subjectId ?? '') ?? [],
          premium: false,
          guardian: !!subjectId && guardians.has(subjectId),
        }),
    };
    const editor: EditorDocumentNormalizer = {
      normalizeNews: jest.fn(),
      normalizeComment: jest.fn(),
      normalizeWiki: (documentJson) => ({
        document: JSON.parse(documentJson) as EditorDocument,
        canonicalJson: documentJson,
        plainText: '',
        searchText: '',
      }),
      normalizeForumTopic: jest.fn(),
      normalizeForumReply: jest.fn(),
      normalizeStaticPage: jest.fn(),
    };
    service = new ResearchLabService(
      fixture.prisma,
      editor,
      authority,
      new AuditWriterService(new AuditRedactionService()),
      new OutboxWriterService(),
      {
        project: (documentJson, actorId) =>
          Promise.resolve({
            documentJson,
            gates: deniedDocuments.has(actorId)
              ? [
                  {
                    gateId: 'fixture',
                    allowed: false,
                    bypassed: false,
                    unmet: [],
                    notice: '',
                  },
                ]
              : [],
          }),
      },
      new ResearchLabMediaAdapter(
        new PrismaMediaAttachmentPolicy(fixture.prisma),
        { open: () => Promise.resolve(null) },
      ),
    );
  }, 60000);

  afterAll(async () => {
    await fixture?.close();
  });

  async function user(guardian = false): Promise<string> {
    const id = randomUUID();
    await fixture.prisma.user.create({
      data: {
        id,
        email: `research-${id}@dss.test`,
        username: `research-${id}`,
        passwordHash: 'fixture-hash',
      },
    });
    authenticated.add(id);
    if (guardian) guardians.add(id);
    return id;
  }

  function content(slug: string, title = 'Research title') {
    return {
      title,
      summary: 'Summary',
      proposedSlug: slug,
      documentJson: JSON.stringify(document),
    };
  }

  it('publishes draft tags and restores them with the source revision', async () => {
    const guardian = await user(true);
    const created = await service.createDraft({
      actorId: guardian,
      ...content('tags-' + randomUUID()),
      tagNames: ['Дані', 'Штучний інтелект'],
    });
    expect(
      service.tagNames(
        (await service.ownDraft(guardian, created.pageId))?.metadata,
      ),
    ).toEqual(['Дані', 'Штучний інтелект']);
    const first = await service.selfPublishDraft({
      actorId: guardian,
      pageId: created.pageId,
      expectedVersion: created.version,
      editSummary: 'Initial tags',
      correlationId: randomUUID(),
    });
    const linked = async () =>
      fixture.prisma.researchPageTag.findMany({
        where: { pageId: created.pageId },
        include: { tag: true },
        orderBy: { tagId: 'asc' },
      });
    expect((await linked()).map(({ tag }) => tag.name).sort()).toEqual([
      'Дані',
      'Штучний інтелект',
    ]);
    const draft = await service.startDraft(guardian, created.pageId);
    const saved = await service.saveDraft({
      actorId: guardian,
      pageId: created.pageId,
      expectedVersion: draft.version,
      ...content('tags-' + randomUUID()),
      tagNames: ['Інженерія'],
    });
    await service.selfPublishDraft({
      actorId: guardian,
      pageId: created.pageId,
      expectedVersion: saved.version,
      editSummary: 'Change tags',
      correlationId: randomUUID(),
    });
    expect((await linked()).map(({ tag }) => tag.name)).toEqual(['Інженерія']);
    await service.rollback({
      actorId: guardian,
      pageId: created.pageId,
      revisionId: first.revisionId,
      expectedPublicationGeneration: 2,
      correlationId: randomUUID(),
    });
    expect((await linked()).map(({ tag }) => tag.name).sort()).toEqual([
      'Дані',
      'Штучний інтелект',
    ]);
  });

  it('projects every accepted contributor without losing historical attribution', async () => {
    const guardian = await user(true);
    const author = await user();
    const created = await service.createDraft({
      actorId: guardian,
      ...content('contributors-' + randomUUID()),
    });
    const first = await service.selfPublishDraft({
      actorId: guardian,
      pageId: created.pageId,
      expectedVersion: created.version,
      editSummary: 'Initial publication',
      correlationId: randomUUID(),
    });
    const authorDraft = await service.startDraft(author, created.pageId);
    const saved = await service.saveDraft({
      actorId: author,
      pageId: created.pageId,
      expectedVersion: authorDraft.version,
      ...content('contributors-' + randomUUID(), 'Accepted contribution'),
    });
    const submitted = await service.submitDraft({
      actorId: author,
      pageId: created.pageId,
      expectedVersion: saved.version,
      editSummary: 'Author contribution',
      correlationId: randomUUID(),
    });
    await service.publishRevision({
      actorId: guardian,
      pageId: created.pageId,
      revisionId: submitted.revisionId,
      correlationId: randomUUID(),
    });
    const rollback = await service.rollback({
      actorId: guardian,
      pageId: created.pageId,
      revisionId: first.revisionId,
      expectedPublicationGeneration: 2,
      reason: 'Restore initial content',
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.researchPageContributor.findMany({
        where: { pageId: created.pageId },
        select: {
          contributorId: true,
          firstRevisionId: true,
          latestRevisionId: true,
          acceptedRevisionCount: true,
        },
        orderBy: { contributorId: 'asc' },
      }),
    ).toEqual(
      [
        {
          contributorId: guardian,
          firstRevisionId: first.revisionId,
          latestRevisionId: rollback.revisionId,
          acceptedRevisionCount: 2,
        },
        {
          contributorId: author,
          firstRevisionId: submitted.revisionId,
          latestRevisionId: submitted.revisionId,
          acceptedRevisionCount: 1,
        },
      ].sort((left, right) =>
        left.contributorId.localeCompare(right.contributorId),
      ),
    );
    const facts = await fixture.prisma.researchPublicationFact.findMany({
      where: { pageId: created.pageId },
      select: {
        id: true,
        sequence: true,
        action: true,
        cause: true,
        sourceRevisionId: true,
      },
      orderBy: { sequence: 'asc' },
    });
    expect(
      facts.map(({ sequence, action, cause, sourceRevisionId }) => ({
        sequence,
        action,
        cause,
        sourceRevisionId,
      })),
    ).toEqual([
      {
        sequence: 1,
        action: 'QUALIFY',
        cause: 'PUBLISHED',
        sourceRevisionId: first.revisionId,
      },
      {
        sequence: 2,
        action: 'WITHDRAW',
        cause: 'REPLACED',
        sourceRevisionId: first.revisionId,
      },
      {
        sequence: 3,
        action: 'QUALIFY',
        cause: 'PUBLISHED',
        sourceRevisionId: submitted.revisionId,
      },
      {
        sequence: 4,
        action: 'WITHDRAW',
        cause: 'ROLLED_BACK',
        sourceRevisionId: submitted.revisionId,
      },
      {
        sequence: 5,
        action: 'QUALIFY',
        cause: 'ROLLED_BACK',
        sourceRevisionId: first.revisionId,
      },
    ]);
    const evidence = await fixture.prisma.$transaction((tx) =>
      new PrismaResearchPublicationEvidenceReader().read(tx, facts[4].id),
    );
    expect(evidence).toMatchObject({
      current: { id: facts[4].id, cause: 'ROLLED_BACK' },
      qualifying: { id: facts[0].id },
      withdrawal: { id: facts[1].id },
    });
    expect(
      await fixture.prisma.outboxEvent.count({
        where: { id: { in: facts.map((fact) => fact.id) } },
      }),
    ).toBe(facts.length);
    expect(
      await fixture.prisma.outboxEvent.findUniqueOrThrow({
        where: { id: facts[2].id },
        select: { payload: true, actorId: true },
      }),
    ).toMatchObject({
      actorId: guardian,
      payload: {
        sourceAuthorId: author,
        sourceRevisionId: submitted.revisionId,
        subscriptionTargets: {
          categoryIds: [],
          manualIds: [],
          collectionIds: [],
          technologyIds: [],
        },
      },
    });
    await service.archive({
      actorId: guardian,
      pageId: created.pageId,
      expectedPublicationGeneration: 3,
      correlationId: randomUUID(),
    });
    await service.restore({
      actorId: guardian,
      pageId: created.pageId,
      expectedPublicationGeneration: 3,
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.researchPublicationFact.findMany({
        where: { pageId: created.pageId, sequence: { gt: 5 } },
        select: { action: true, cause: true, sourceRevisionId: true },
        orderBy: { sequence: 'asc' },
      }),
    ).toEqual([
      {
        action: 'WITHDRAW',
        cause: 'ARCHIVED',
        sourceRevisionId: first.revisionId,
      },
      {
        action: 'QUALIFY',
        cause: 'RESTORED',
        sourceRevisionId: first.revisionId,
      },
    ]);
    await expect(
      fixture.prisma.researchPublicationFact.delete({
        where: { id: facts[0].id },
      }),
    ).rejects.toThrow();
  });

  it('retains READY cover and embedded files through draft and revision transitions', async () => {
    const author = await user();
    const other = await user();
    const makeMedia = async (ownerId: string, status: 'READY' | 'PENDING') => {
      const key = randomUUID();
      return (
        await fixture.prisma.media.create({
          data: {
            ownerId,
            kind: 'DOCUMENT',
            status,
            visibility: 'PRIVATE',
            storageProvider: 'LOCAL',
            bucket: 'research-media-fixture',
            storageKey: key,
            originalFilename: 'cover.png',
            mimeType: 'image/png',
            extension: 'png',
            size: 10,
            checksum: key,
          },
        })
      ).id;
    };
    const own = await makeMedia(author, 'READY');
    const embedded = await makeMedia(author, 'READY');
    const pending = await makeMedia(author, 'PENDING');
    const foreign = await makeMedia(other, 'READY');
    const guardedDraftId = randomUUID();
    await expect(
      fixture.prisma.$transaction((tx) =>
        new ResearchLabMediaAdapter(
          new PrismaMediaAttachmentPolicy(fixture.prisma),
          { open: () => Promise.resolve(null) },
        ).syncDraft(tx, guardedDraftId, author, [pending]),
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(
      await fixture.prisma.mediaReference.count({
        where: { targetType: 'ResearchDraft', targetId: guardedDraftId },
      }),
    ).toBe(0);
    const input = {
      ...content('media-' + randomUUID()),
      documentJson: JSON.stringify({
        ...document,
        content: {
          ...document.content,
          content: [{ type: 'mediaReference', attrs: { mediaId: embedded } }],
        },
      }),
    };
    for (const coverMediaId of [pending, foreign, randomUUID()]) {
      await expect(
        service.createDraft({ actorId: author, ...input, coverMediaId }),
      ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    }
    const draft = await service.createDraft({
      actorId: author,
      ...input,
      coverMediaId: own,
    });
    const scope = (targetType: string, targetId: string) => ({
      targetType,
      targetId,
      removedAt: null,
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchDraft', draft.draftId),
      }),
    ).toBe(2);
    const saved = await service.saveDraft({
      actorId: author,
      pageId: draft.pageId,
      expectedVersion: draft.version,
      ...input,
      coverMediaId: null,
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchDraft', draft.draftId),
      }),
    ).toBe(1);
    const restored = await service.saveDraft({
      actorId: author,
      pageId: draft.pageId,
      expectedVersion: saved.version,
      ...input,
      coverMediaId: own,
    });
    const submitted = await service.submitDraft({
      actorId: author,
      pageId: draft.pageId,
      expectedVersion: restored.version,
      editSummary: 'Cover',
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchDraft', draft.draftId),
      }),
    ).toBe(0);
    expect(
      await fixture.prisma.mediaReference.findMany({
        where: scope('ResearchRevision', submitted.revisionId),
        select: { mediaId: true },
        orderBy: { mediaId: 'asc' },
      }),
    ).toEqual([own, embedded].sort().map((mediaId) => ({ mediaId })));
    const discarded = await service.createDraft({
      actorId: author,
      ...content('discard-media-' + randomUUID()),
      coverMediaId: own,
    });
    await service.discardDraft(
      author,
      discarded.pageId,
      discarded.draftId,
      discarded.version,
    );
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchDraft', discarded.draftId),
      }),
    ).toBe(0);
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchRevision', submitted.revisionId),
      }),
    ).toBe(2);
    guardians.add(author);
    moderators.add(author);
    await service.publishRevision({
      actorId: author,
      pageId: draft.pageId,
      revisionId: submitted.revisionId,
      correlationId: randomUUID(),
    });
    const nextDraft = await service.startDraft(author, draft.pageId);
    const noFiles = await service.saveDraft({
      actorId: author,
      pageId: draft.pageId,
      expectedVersion: nextDraft.version,
      ...content('media-next-' + randomUUID()),
      coverMediaId: null,
    });
    const replacement = await service.selfPublishDraft({
      actorId: author,
      pageId: draft.pageId,
      expectedVersion: noFiles.version,
      editSummary: 'Replace files',
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchRevision', submitted.revisionId),
      }),
    ).toBe(0);
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchRevision', replacement.revisionId),
      }),
    ).toBe(0);
    const restoredRevision = await service.rollback({
      actorId: author,
      pageId: draft.pageId,
      revisionId: submitted.revisionId,
      expectedPublicationGeneration: 2,
      reason: 'Restore files',
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchRevision', restoredRevision.revisionId),
      }),
    ).toBe(2);
    await service.tombstone({
      actorId: author,
      pageId: draft.pageId,
      expectedPublicationGeneration: 3,
      reason: 'Close page',
      correlationId: randomUUID(),
    });
    expect(
      await fixture.prisma.mediaReference.count({
        where: scope('ResearchRevision', restoredRevision.revisionId),
      }),
    ).toBe(0);
  });

  it('applies the same READY and reference rules to S3 media', async () => {
    const author = await user();
    const key = randomUUID();
    const media = await fixture.prisma.media.create({
      data: {
        ownerId: author,
        kind: 'DOCUMENT',
        status: 'READY',
        visibility: 'PRIVATE',
        storageProvider: 'S3',
        bucket: 'research-media-fixture',
        storageKey: key,
        originalFilename: 's3.png',
        mimeType: 'image/png',
        extension: 'png',
        size: 10,
        checksum: key,
      },
    });
    const adapter = new ResearchLabMediaAdapter(
      new PrismaMediaAttachmentPolicy(fixture.prisma),
      { open: () => Promise.resolve(null) },
    );
    const revisionId = randomUUID();
    await fixture.prisma.media.update({
      where: { id: media.id },
      data: { status: 'PENDING' },
    });
    await expect(
      fixture.prisma.$transaction((tx) =>
        adapter.syncRevision(tx, revisionId, author, [media.id]),
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await fixture.prisma.media.update({
      where: { id: media.id },
      data: { status: 'READY' },
    });
    await fixture.prisma.$transaction((tx) =>
      adapter.syncRevision(tx, revisionId, author, [media.id]),
    );
    expect(
      await fixture.prisma.mediaReference.count({
        where: { mediaId: media.id, targetId: revisionId, removedAt: null },
      }),
    ).toBe(1);
    const cleanup = new PrismaMediaLibraryOperations(
      new AuditWriterService(new AuditRedactionService()),
    );
    const cutoff = new Date(Date.now() + 60_000);
    const claim = () =>
      fixture.prisma.$transaction((tx) =>
        cleanup.claimCleanupCandidates(tx, cutoff, 1, { id: media.id }),
      );
    expect(await claim()).toEqual([]);
    await fixture.prisma.$transaction((tx) =>
      adapter.releaseRevision(tx, revisionId),
    );
    expect(
      await fixture.prisma.mediaReference.count({
        where: { mediaId: media.id, targetId: revisionId, removedAt: null },
      }),
    ).toBe(0);
    expect(await claim()).toEqual([
      {
        mediaId: media.id,
        objects: [
          { storageProvider: 'S3', bucket: media.bucket, storageKey: key },
        ],
      },
    ]);
  });

  it.each(['reference first', 'cleanup first'] as const)(
    'serializes S3 Research Lab references with Media cleanup (%s)',
    async (order) => {
      const author = await user();
      const storageKey = randomUUID();
      const media = await fixture.prisma.media.create({
        data: {
          ownerId: author,
          kind: 'DOCUMENT',
          status: 'READY',
          visibility: 'PRIVATE',
          storageProvider: 'S3',
          bucket: 'research-media-fixture',
          storageKey,
          originalFilename: 'race.png',
          mimeType: 'image/png',
          extension: 'png',
          size: 10,
          checksum: storageKey,
        },
      });
      const adapter = new ResearchLabMediaAdapter(
        new PrismaMediaAttachmentPolicy(fixture.prisma),
        { open: () => Promise.resolve(null) },
      );
      const cleanup = new PrismaMediaLibraryOperations(
        new AuditWriterService(new AuditRedactionService()),
      );
      const revisionId = randomUUID();
      const cutoff = new Date(Date.now() + 60_000);
      let release = () => {};
      let signal = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const entered = new Promise<void>((resolve) => {
        signal = resolve;
      });
      const attach = () =>
        fixture.prisma.$transaction((tx) =>
          adapter.syncRevision(tx, revisionId, author, [media.id]),
        );
      const claim = () =>
        fixture.prisma.$transaction((tx) =>
          cleanup.claimCleanupCandidates(tx, cutoff, 1, { id: media.id }),
        );
      if (order === 'reference first') {
        const first = fixture.prisma.$transaction(async (tx) => {
          await adapter.syncRevision(tx, revisionId, author, [media.id]);
          signal();
          await held;
        });
        try {
          await entered;
          const second = claim();
          release();
          await first;
          expect(await second).toEqual([]);
          expect(
            await fixture.prisma.mediaReference.count({
              where: {
                mediaId: media.id,
                targetId: revisionId,
                removedAt: null,
              },
            }),
          ).toBe(1);
          expect(
            (
              await fixture.prisma.media.findUniqueOrThrow({
                where: { id: media.id },
              })
            ).status,
          ).toBe('READY');
        } finally {
          release();
          await first.catch(() => undefined);
        }
      } else {
        const first = fixture.prisma.$transaction(async (tx) => {
          const candidates = await cleanup.claimCleanupCandidates(
            tx,
            cutoff,
            1,
            { id: media.id },
          );
          signal();
          await held;
          return candidates;
        });
        try {
          await entered;
          const second = attach();
          release();
          expect(await first).toEqual([
            {
              mediaId: media.id,
              objects: [
                { storageProvider: 'S3', bucket: media.bucket, storageKey },
              ],
            },
          ]);
          await expect(second).rejects.toMatchObject({ code: 'INVALID_STATE' });
          expect(
            await fixture.prisma.mediaReference.count({
              where: {
                mediaId: media.id,
                targetId: revisionId,
                removedAt: null,
              },
            }),
          ).toBe(0);
          expect(
            (
              await fixture.prisma.media.findUniqueOrThrow({
                where: { id: media.id },
              })
            ).status,
          ).toBe('DELETING');
        } finally {
          release();
          await first.catch(() => undefined);
        }
      }
    },
  );

  it('releases an unsubmitted route only for the current draft and version', async () => {
    const author = await user(),
      other = await user();
    const input = content('discard-' + randomUUID());
    const { pageId, draftId } = await service.createDraft({
      actorId: author,
      ...input,
    });
    await service.saveDraft({
      actorId: author,
      pageId,
      expectedVersion: 1,
      ...input,
    });
    for (const [actor, id, version] of [
      [other, draftId, 2],
      [author, draftId, 1],
      [author, randomUUID(), 2],
    ] as const) {
      await expect(
        service.discardDraft(actor, pageId, id, version),
      ).rejects.toMatchObject({ code: 'DRAFT_CONFLICT' });
    }
    expect(await service.ownDraft(author, pageId)).toMatchObject({
      id: draftId,
      version: 2,
    });
    expect(
      await service.discardDraft(author, pageId, draftId, 2),
    ).toMatchObject({ routeReleased: true });
    const replacement = await service.createDraft({ actorId: other, ...input });
    expect(replacement.pageId).not.toBe(pageId);
  });

  it('keeps the route and first submitted revision when a returned draft is discarded', async () => {
    const author = await user(),
      guardian = await user(true);
    const input = content('reviewed-discard-' + randomUUID());
    const { pageId, draftId } = await service.createDraft({
      actorId: author,
      ...input,
    });
    const { revisionId } = await service.submitDraft({
      actorId: author,
      pageId,
      expectedVersion: 1,
      editSummary: 'Review',
      correlationId: randomUUID(),
    });
    await service.requestChanges({
      actorId: guardian,
      pageId,
      revisionId,
      reason: 'More context',
      correlationId: randomUUID(),
    });
    const returned = await service.ownDraft(author, pageId);
    expect(returned).toMatchObject({ version: 1 });
    await expect(
      service.discardDraft(author, pageId, draftId, 1),
    ).rejects.toMatchObject({ code: 'DRAFT_CONFLICT' });
    expect(
      await service.discardDraft(author, pageId, returned!.id, 1),
    ).toMatchObject({ routeReleased: false });
    expect(
      await fixture.prisma.researchRevision.findUnique({
        where: { id: revisionId },
      }),
    ).toMatchObject({ pageId, state: 'CHANGES_REQUESTED' });
    await expect(
      service.createDraft({ actorId: guardian, ...input }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });

  it('keeps drafts private and permits only one compare-and-swap save', async () => {
    const author = await user();
    const stranger = await user();
    const created = await service.createDraft({
      actorId: author,
      ...content(`private-${randomUUID()}`),
    });

    await expect(
      service.ownDraft(stranger, created.pageId),
    ).resolves.toBeNull();
    const attempts = await Promise.allSettled([
      service.saveDraft({
        actorId: author,
        pageId: created.pageId,
        expectedVersion: 1,
        ...content(`private-a-${randomUUID()}`, 'First'),
      }),
      service.saveDraft({
        actorId: author,
        pageId: created.pageId,
        expectedVersion: 1,
        ...content(`private-b-${randomUUID()}`, 'Second'),
      }),
    ]);
    expect(
      attempts.filter(({ status }) => status === 'fulfilled'),
    ).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === 'rejected')).toHaveLength(
      1,
    );
    const stored = await service.ownDraft(author, created.pageId);
    expect(stored?.version).toBe(2);
  });

  it('requires moderation and the current audience before changing who can read a page', async () => {
    const guardian = await user(true),
      moderator = await user(),
      outsider = await user();
    moderators.add(moderator);
    moderators.add(outsider);
    const { pageId } = await service.createDraft({
      actorId: guardian,
      ...content('aud-' + randomUUID()),
    });
    await service.selfPublishDraft({
      actorId: guardian,
      pageId,
      expectedVersion: 1,
      editSummary: 'Initial',
      correlationId: randomUUID(),
    });
    await expect(
      service.setAudience(guardian, pageId, 'MEMBERS', []),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      service.setAudience(moderator, pageId, 'GROUPS', []),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    memberships.set(moderator, ['group:editors']);
    expect(
      await service.setAudience(moderator, pageId, 'GROUPS', [
        'editors',
        'editors',
      ]),
    ).toEqual({ visibility: 'GROUPS', groupKeys: ['editors'] });
    await service.setAudience(moderator, pageId, 'GROUPS', ['editors']);
    await expect(
      service.setAudience(outsider, pageId, 'PUBLIC', []),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await service.audiencePolicy(moderator, pageId)).toEqual({
      visibility: 'GROUPS',
      groupKeys: ['editors'],
    });
    await expect(
      service.audiencePolicy(outsider, pageId),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      service.setInteractionSetting(guardian, pageId, 'allowRating', false),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      service.setInteractionSetting(outsider, pageId, 'allowComments', false),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await Promise.all([
      service.setInteractionSetting(moderator, pageId, 'allowComments', false),
      service.setInteractionSetting(moderator, pageId, 'allowRating', false),
    ]);
    expect(await service.interactionSettings(moderator, pageId)).toEqual({
      allowComments: false,
      allowRating: false,
    });
    await service.setInteractionSetting(
      moderator,
      pageId,
      'allowComments',
      false,
    );
    expect(
      await fixture.prisma.auditRecord.count({
        where: {
          targetId: pageId,
          action: 'research_lab.interaction_setting_updated',
        },
      }),
    ).toBe(2);
    expect(
      await service.setInteractionSetting(
        moderator,
        pageId,
        'allowRating',
        true,
      ),
    ).toEqual({ allowComments: false, allowRating: true });
    const audit = await fixture.prisma.auditRecord.findMany({
      where: { targetId: pageId, action: 'research_lab.audience_updated' },
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorId: moderator,
      metadata: {
        previousVisibility: 'PUBLIC',
        visibility: 'GROUPS',
        groupKeys: ['editors'],
      },
    });
    await service.setAudience(moderator, pageId, 'MEMBERS', []);
    expect(
      await fixture.prisma.researchPageAudienceGroup.count({
        where: { pageId },
      }),
    ).toBe(0);
    await service.setAudience(outsider, pageId, 'PUBLIC', []);
  });

  it('checks current audience before reading, saving or submitting a private draft', async () => {
    const actorId = await user(true);
    const input = content('audience-' + randomUUID());
    const { pageId, draftId } = await service.createDraft({
      actorId,
      ...input,
    });
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: {
        visibility: 'GROUPS',
        audienceGroups: { create: { groupKey: 'lab' } },
      },
    });
    memberships.set(actorId, ['group:lab']);
    expect(await service.ownDraft(actorId, pageId)).toMatchObject({
      id: draftId,
    });
    memberships.set(actorId, ['role:lab', 'lab']);
    expect(await service.ownDraft(actorId, pageId)).toBeNull();
    await expect(
      service.saveDraft({ actorId, pageId, expectedVersion: 1, ...input }),
    ).rejects.toMatchObject({ code: 'DRAFT_CONFLICT' });
    await expect(
      service.submitDraft({
        actorId,
        pageId,
        expectedVersion: 1,
        editSummary: 'Review',
        policySnapshotHash: 'policy',
        correlationId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(
      await fixture.prisma.researchDraft.findUniqueOrThrow({
        where: { id: draftId },
      }),
    ).toMatchObject({ version: 1 });
    expect(
      await fixture.prisma.researchRevision.count({ where: { pageId } }),
    ).toBe(0);
  });
  it.each(['submitDraft', 'selfPublishDraft'] as const)(
    '%s preserves an autosave committed after its draft read',
    async (operation) => {
      const actorId = await user(operation === 'selfPublishDraft');
      const { pageId, draftId } = await service.createDraft({
        actorId,
        ...content('race-' + randomUUID()),
      });
      let result: Promise<void> | undefined;
      await fixture.prisma.$transaction(async (tx) => {
        await tx.researchDraft.update({
          where: { id: draftId },
          data: { version: { increment: 1 }, title: 'Concurrent autosave' },
        });
        result = expect(
          service[operation]({
            actorId,
            pageId,
            expectedVersion: 1,
            editSummary: 'Submission',
            policySnapshotHash: 'policy-v1',
            correlationId: randomUUID(),
          }),
        ).rejects.toMatchObject({ code: 'DRAFT_CONFLICT' });
        // Release the autosave only once PostgreSQL confirms the conflicting write.
        const [blocker] = await tx.$queryRaw<
          { pid: number }[]
        >`SELECT pg_backend_pid() AS pid`;
        for (;;) {
          const [row] = await fixture.prisma.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS (SELECT 1 FROM pg_stat_activity
              WHERE ${blocker.pid}::int = ANY(pg_blocking_pids(pid))
              AND query ILIKE '%DELETE%research_drafts%') AS waiting`;
          if (row.waiting) break;
        }
      });
      await result;
      expect(await service.ownDraft(actorId, pageId)).toMatchObject({
        version: 2,
        title: 'Concurrent autosave',
      });
      expect(
        await fixture.prisma.researchRevision.count({ where: { pageId } }),
      ).toBe(0);
      expect(
        await fixture.prisma.researchReviewDecision.count({
          where: { pageId },
        }),
      ).toBe(0);
      expect(
        await fixture.prisma.researchPage.findUniqueOrThrow({
          where: { id: pageId },
        }),
      ).toMatchObject({ publishedRevisionId: null, publicationGeneration: 0 });
    },
  );

  it('freezes a submission and serializes concurrent Guardian decisions', async () => {
    const author = await user();
    const guardian = await user(true);
    const created = await service.createDraft({
      actorId: author,
      ...content(`review-${randomUUID()}`),
    });
    const submitted = await service.submitDraft({
      actorId: author,
      pageId: created.pageId,
      expectedVersion: 1,
      editSummary: 'Submit for review',
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    });
    const decision = {
      actorId: guardian,
      pageId: created.pageId,
      revisionId: submitted.revisionId,
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    };
    const attempts = await Promise.allSettled([
      service.publishRevision(decision),
      service.rejectRevision({ ...decision, correlationId: randomUUID() }),
    ]);
    expect(
      attempts.filter(({ status }) => status === 'fulfilled'),
    ).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === 'rejected')).toHaveLength(
      1,
    );
    const revision = await fixture.prisma.researchRevision.findUniqueOrThrow({
      where: { id: submitted.revisionId },
    });
    expect(['PUBLISHED', 'REJECTED']).toContain(revision.state);
    expect(
      await fixture.prisma.researchReviewDecision.count({
        where: { revisionId: submitted.revisionId },
      }),
    ).toBe(2);
  });

  it.each(['publish first', 'rollback first', 'concurrent'] as const)(
    'commits only one competing publication or rollback (%s)',
    async (order) => {
      const actorId = await user(true);
      const slug = 'race-' + randomUUID();
      const { pageId } = await service.createDraft({
        actorId,
        ...content(slug, 'Original'),
      });
      const command = {
        actorId,
        pageId,
        editSummary: 'Reviewed',
        correlationId: randomUUID(),
      };
      const original = await service.selfPublishDraft({
        ...command,
        expectedVersion: 1,
      });
      const edit = async (title: string) => {
        const draft = await service.startDraft(actorId, pageId);
        return service.saveDraft({
          actorId,
          pageId,
          expectedVersion: draft.version,
          ...content(slug, title),
        });
      };
      const second = await edit('Current');
      const current = await service.selfPublishDraft({
        ...command,
        correlationId: randomUUID(),
        expectedVersion: second.version,
      });
      const third = await edit('Proposed');
      const proposed = await service.submitDraft({
        ...command,
        correlationId: randomUUID(),
        expectedVersion: third.version,
      });
      const publish = () =>
        service.publishRevision({
          ...command,
          correlationId: randomUUID(),
          revisionId: proposed.revisionId,
        });
      const rollback = () =>
        service.rollback({
          ...command,
          correlationId: randomUUID(),
          revisionId: original.revisionId,
          expectedPublicationGeneration: 2,
        });
      const outbox = () =>
        fixture.prisma.outboxEvent.count({ where: { aggregateId: pageId } });
      const audit = () =>
        fixture.prisma.auditRecord.count({ where: { targetId: pageId } });
      const decisions = () =>
        fixture.prisma.researchReviewDecision.count({ where: { pageId } });
      const before = await Promise.all([outbox(), audit(), decisions()]);
      let winner: Awaited<ReturnType<typeof publish>>;
      if (order === 'concurrent') {
        const results = await Promise.allSettled([publish(), rollback()]);
        const won = results.filter((r) => r.status === 'fulfilled');
        expect(won).toHaveLength(1);
        expect(results.find((r) => r.status === 'rejected')).toMatchObject({
          reason: { code: 'REVISION_CONFLICT' },
        });
        winner = won[0].value;
      } else {
        const [first, last] =
          order === 'publish first' ? [publish, rollback] : [rollback, publish];
        winner = await first();
        await expect(last()).rejects.toMatchObject({
          code: 'REVISION_CONFLICT',
        });
      }
      const rows = await fixture.prisma.researchRevision.findMany({
        where: { pageId },
        orderBy: { number: 'asc' },
      });
      const rolledBack = winner.revisionId !== proposed.revisionId;
      expect(rows.map((row) => [row.title, row.state])).toEqual([
        ['Original', 'SUPERSEDED'],
        ['Current', 'SUPERSEDED'],
        ['Proposed', rolledBack ? 'IN_REVIEW' : 'PUBLISHED'],
        ...(rolledBack ? [['Original', 'PUBLISHED']] : []),
      ]);
      if (rolledBack)
        expect(rows[3]).toMatchObject({
          rollbackFromRevisionId: original.revisionId,
          basePublishedRevisionId: current.revisionId,
          document: rows[0].document,
          contentHash: rows[0].contentHash,
        });
      expect(
        await fixture.prisma.researchPage.findUniqueOrThrow({
          where: { id: pageId },
        }),
      ).toMatchObject({
        publishedRevisionId: winner.revisionId,
        publicationGeneration: 3,
      });
      expect(await Promise.all([outbox(), audit(), decisions()])).toEqual([
        before[0] + 3,
        before[1] + 1,
        before[2] + 1,
      ]);
      const publicationFacts =
        await fixture.prisma.researchPublicationFact.findMany({
          where: { pageId, generation: 3 },
          orderBy: { sequence: 'asc' },
        });
      expect(
        publicationFacts.map(({ action, cause, sourceRevisionId }) => ({
          action,
          cause,
          sourceRevisionId,
        })),
      ).toEqual([
        {
          action: 'WITHDRAW',
          cause: rolledBack ? 'ROLLED_BACK' : 'REPLACED',
          sourceRevisionId: current.revisionId,
        },
        {
          action: 'QUALIFY',
          cause: rolledBack ? 'ROLLED_BACK' : 'PUBLISHED',
          sourceRevisionId: rolledBack
            ? original.revisionId
            : proposed.revisionId,
        },
      ]);
      expect(
        await fixture.prisma.outboxEvent.count({
          where: { id: { in: publicationFacts.map(({ id }) => id) } },
        }),
      ).toBe(2);
    },
  );

  it('allows explicit Guardian self-publish with complete decision history', async () => {
    const guardian = await user(true);
    const created = await service.createDraft({
      actorId: guardian,
      ...content(`guardian-${randomUUID()}`),
    });
    const published = await service.selfPublishDraft({
      actorId: guardian,
      pageId: created.pageId,
      expectedVersion: 1,
      editSummary: 'Guardian edit',
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    });
    const page = await fixture.prisma.researchPage.findUniqueOrThrow({
      where: { id: created.pageId },
    });
    expect(page).toMatchObject({
      state: 'ACTIVE',
      publishedRevisionId: published.revisionId,
      publicationGeneration: 1,
    });
    const decisions = await fixture.prisma.researchReviewDecision.findMany({
      where: { revisionId: published.revisionId },
      orderBy: { createdAt: 'asc' },
      select: { action: true, actorId: true },
    });
    expect(decisions).toEqual([
      { action: 'SUBMITTED', actorId: guardian },
      { action: 'PUBLISHED', actorId: guardian },
    ]);
    const contributor = await user();
    await expect(
      service.startDraft(contributor, created.pageId),
    ).resolves.toMatchObject({ pageId: created.pageId, version: 1 });
  });

  it('uses the trusted edit groups of each page and rechecks them on save and submission', async () => {
    const guardian = await user(true);
    const editor = await user();
    const pages: { pageId: string; input: ReturnType<typeof content> }[] = [];
    for (const group of ['database-editors', 'design-editors']) {
      const input = content('trusted-' + randomUUID());
      const { pageId } = await service.createDraft({
        actorId: guardian,
        ...input,
      });
      await service.selfPublishDraft({
        actorId: guardian,
        pageId,
        expectedVersion: 1,
        editSummary: 'Initial',
        correlationId: randomUUID(),
      });
      await service.setTrustedEditors(guardian, pageId, [group]);
      pages.push({ pageId, input });
    }
    const [database, design] = pages;
    const policy = {
      protectionLevel: 'TRUSTED',
      trustedEditGroupKeys: ['database-editors'],
    };
    expect(await service.editPolicy(guardian, database.pageId)).toEqual(policy);
    await expect(
      service.editPolicy(editor, database.pageId),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      service.setEditProtection(editor, database.pageId, 'OPEN'),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await service.setEditProtection(guardian, database.pageId, 'LOCKED');
    await expect(
      service.startDraft(guardian, database.pageId),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await service.setEditProtection(guardian, database.pageId, 'GUARDIAN_ONLY');
    await expect(
      service.startDraft(editor, database.pageId),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await service.setEditProtection(guardian, database.pageId, 'OPEN');
    await expect(
      service.startDraft(editor, database.pageId),
    ).resolves.toMatchObject({ version: 1 });
    expect(
      await service.setEditProtection(guardian, database.pageId, 'TRUSTED'),
    ).toEqual(policy);
    memberships.set(editor, ['group:database-editors']);
    await expect(
      service.setTrustedEditors(editor, design.pageId, ['database-editors']),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      service.startDraft(editor, design.pageId),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await service.startDraft(editor, database.pageId);
    const save = {
      actorId: editor,
      pageId: database.pageId,
      expectedVersion: 1,
      ...database.input,
    };
    const submit = {
      actorId: editor,
      pageId: database.pageId,
      expectedVersion: 2,
      editSummary: 'Proposed edit',
      correlationId: randomUUID(),
    };
    memberships.delete(editor);
    await expect(service.saveDraft(save)).rejects.toMatchObject({
      code: 'DRAFT_CONFLICT',
    });
    memberships.set(editor, ['group:database-editors']);
    await expect(service.saveDraft(save)).resolves.toMatchObject({
      version: 2,
    });
    await service.setTrustedEditors(guardian, database.pageId, []);
    await expect(service.submitDraft(submit)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await service.setTrustedEditors(guardian, database.pageId, [
      'database-editors',
    ]);
    await expect(service.submitDraft(submit)).resolves.toMatchObject({
      state: 'IN_REVIEW',
    });
  });

  it('records a change request while preserving the newer private draft', async () => {
    const guardian = await user(true);
    const author = await user();
    const input = content('review-' + randomUUID());
    const { pageId } = await service.createDraft({
      actorId: guardian,
      ...input,
    });
    await service.selfPublishDraft({
      actorId: guardian,
      pageId,
      expectedVersion: 1,
      editSummary: 'Initial',
      correlationId: randomUUID(),
    });
    await service.startDraft(author, pageId);
    const submitted = await service.submitDraft({
      actorId: author,
      pageId,
      expectedVersion: 1,
      editSummary: 'Proposal',
      correlationId: randomUUID(),
    });
    await service.startDraft(author, pageId);
    await service.saveDraft({
      actorId: author,
      pageId,
      expectedVersion: 1,
      ...input,
      title: 'Unsubmitted work',
    });
    const before = await service.ownDraft(author, pageId);
    expect(before).toMatchObject({ version: 2, title: 'Unsubmitted work' });
    const correlationId = randomUUID();
    await expect(
      service.requestChanges({
        actorId: guardian,
        pageId,
        revisionId: submitted.revisionId,
        reason: 'Add sources',
        correlationId,
      }),
    ).resolves.toMatchObject({ state: 'CHANGES_REQUESTED' });
    expect(await service.ownDraft(author, pageId)).toEqual(before);
    expect(
      await fixture.prisma.researchReviewDecision.count({
        where: {
          revisionId: submitted.revisionId,
          action: 'CHANGES_REQUESTED',
          auditCorrelationId: correlationId,
        },
      }),
    ).toBe(1);
  });

  it('opens a fresh private draft when a Guardian requests changes', async () => {
    const author = await user();
    const guardian = await user(true);
    const created = await service.createDraft({
      actorId: author,
      ...content(`changes-${randomUUID()}`),
    });
    const submitted = await service.submitDraft({
      actorId: author,
      pageId: created.pageId,
      expectedVersion: 1,
      editSummary: 'Needs review',
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    });
    await service.requestChanges({
      actorId: guardian,
      pageId: created.pageId,
      revisionId: submitted.revisionId,
      reason: 'Add sources',
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    });
    await expect(
      service.ownDraft(author, created.pageId),
    ).resolves.toMatchObject({
      version: 1,
      title: 'Research title',
    });
    const history = (viewer: string) =>
      service.reviewHistory(viewer, created.pageId, submitted.revisionId);
    const decisions = await history(author);
    expect(decisions.map(({ action }) => action)).toEqual([
      'SUBMITTED',
      'CHANGES_REQUESTED',
    ]);
    expect(decisions[1]).toMatchObject({
      actorId: guardian,
      reason: 'Add sources',
    });
    expect(await history(guardian)).toEqual(decisions);
    expect(await history(await user())).toEqual([]);
    guardians.delete(guardian);
    expect(await history(guardian)).toEqual([]);
    await expect(
      fixture.prisma.researchRevision.findUniqueOrThrow({
        where: { id: submitted.revisionId },
      }),
    ).resolves.toMatchObject({ state: 'CHANGES_REQUESTED' });
  });

  it('preserves the removal reason and published pointer when rollback follows a tombstone', async () => {
    const actorId = await user(true);
    const { pageId } = await service.createDraft({
      actorId,
      ...content('rollback-' + randomUUID()),
    });
    const command = {
      actorId,
      pageId,
      policySnapshotHash: 'policy-v1',
      correlationId: randomUUID(),
    };
    const { revisionId } = await service.selfPublishDraft({
      ...command,
      expectedVersion: 1,
      editSummary: 'Initial publication',
    });
    await expect(
      service.tombstone({
        ...command,
        expectedPublicationGeneration: 1,
        reason: 'Removed by reviewer',
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    const moderator = await user();
    moderators.add(moderator);
    memberships.set(actorId, ['group:editors']);
    await service.setAudience(moderator, pageId, 'GROUPS', ['editors']);
    const removal = {
      ...command,
      actorId: moderator,
      expectedPublicationGeneration: 1,
      reason: 'Removed by reviewer',
    };
    const before = await fixture.prisma.researchPage.findUniqueOrThrow({
      where: { id: pageId },
    });
    await expect(service.tombstone(removal)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(
      await fixture.prisma.researchPage.findUniqueOrThrow({
        where: { id: pageId },
      }),
    ).toEqual(before);
    expect(
      await fixture.prisma.interactionTarget.findUniqueOrThrow({
        where: { id: before.interactionTargetId },
      }),
    ).toMatchObject({ status: 'ACTIVE' });
    expect(
      await fixture.prisma.auditRecord.count({
        where: { targetId: pageId, action: 'research_lab.page_tombstoned' },
      }),
    ).toBe(0);
    expect(
      await fixture.prisma.outboxEvent.count({
        where: {
          aggregateId: pageId,
          eventName: 'research-lab.page.tombstoned.v1',
        },
      }),
    ).toBe(0);
    memberships.set(moderator, ['group:editors']);
    await service.tombstone(removal);
    await expect(service.tombstone(removal)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const removed = await fixture.prisma.researchPage.findUniqueOrThrow({
      where: { id: pageId },
    });
    await expect(
      service.rollback({
        ...command,
        revisionId,
        expectedPublicationGeneration: removed.publicationGeneration,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(
      await fixture.prisma.researchPage.findUniqueOrThrow({
        where: { id: pageId },
      }),
    ).toEqual(removed);
    expect(
      await fixture.prisma.auditRecord.findFirstOrThrow({
        where: { targetId: pageId, action: 'research_lab.page_tombstoned' },
      }),
    ).toMatchObject({
      actorId: moderator,
      reason: 'Removed by reviewer',
      correlationId: command.correlationId,
    });
    const event = await fixture.prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: pageId,
        eventName: 'research-lab.page.tombstoned.v1',
      },
    });
    expect(event.payload).toEqual({ pageId, publicationGeneration: 1 });
    expect(removed).toMatchObject({
      state: 'TOMBSTONED',
      publishedRevisionId: revisionId,
      tombstonedById: moderator,
      tombstoneReason: 'Removed by reviewer',
    });
    expect(
      await fixture.prisma.researchRevision.count({ where: { pageId } }),
    ).toBe(1);
    expect(
      await fixture.prisma.researchPublicationFact.findMany({
        where: { pageId },
        select: { action: true, cause: true, sourceRevisionId: true },
        orderBy: { sequence: 'asc' },
      }),
    ).toEqual([
      { action: 'QUALIFY', cause: 'PUBLISHED', sourceRevisionId: revisionId },
      { action: 'WITHDRAW', cause: 'TOMBSTONED', sourceRevisionId: revisionId },
    ]);
  });

  it('fails closed when Guardian authority is revoked before a read', async () => {
    const guardian = await user(true);
    guardians.delete(guardian);
    await expect(service.reviewQueue(guardian)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
  });
  it('preserves direct aliases across slug changes and serializes competing claims', async () => {
    const actorId = await user(true);
    const first = 'first-' + randomUUID(),
      other = 'other-' + randomUUID(),
      shared = 'shared-' + randomUUID();
    const publish = async (slug: string) => {
      const { pageId } = await service.createDraft({
        actorId,
        ...content(slug),
      });
      await service.selfPublishDraft({
        actorId,
        pageId,
        expectedVersion: 1,
        editSummary: 'Initial',
        policySnapshotHash: 'policy',
        correlationId: randomUUID(),
      });
      return pageId;
    };
    const rename = async (pageId: string, slug: string) => {
      const draft = await service.startDraft(actorId, pageId);
      const saved = await service.saveDraft({
        actorId,
        pageId,
        expectedVersion: draft.version,
        ...content(slug),
      });
      return service.selfPublishDraft({
        actorId,
        pageId,
        expectedVersion: saved.version,
        editSummary: 'Rename',
        policySnapshotHash: 'policy',
        correlationId: randomUUID(),
      });
    };
    const ids = await Promise.all([publish(first), publish(other)]);
    const result = await Promise.allSettled(
      ids.map((id) => rename(id, shared)),
    );
    expect(result.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
    expect(result.find((row) => row.status === 'rejected')).toMatchObject({
      reason: { code: 'REVISION_CONFLICT' },
    });
    const winner = result.findIndex((row) => row.status === 'fulfilled');
    const original = [first, other][winner],
      pageId = ids[winner];
    expect(
      await fixture.prisma.researchSlugAlias.findUniqueOrThrow({
        where: { language_slug: { language: 'uk', slug: original } },
      }),
    ).toMatchObject({ pageId });
    await expect(
      service.createDraft({ actorId, ...content(original) }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await rename(pageId, original);
    expect(
      await fixture.prisma.researchSlugAlias.findMany({
        where: { pageId },
        select: { slug: true },
      }),
    ).toEqual([{ slug: shared }]);
    expect(
      await fixture.prisma.researchPage.findUniqueOrThrow({
        where: { id: pageId },
      }),
    ).toMatchObject({ slug: original, publicationGeneration: 3 });
  });
  it('rechecks block access on a previously created draft and preserves its contents after denial', async () => {
    const actorId = await user(true);
    const input = content('gated-' + randomUUID());
    const { pageId, draftId } = await service.createDraft({
      actorId,
      ...input,
    });
    deniedDocuments.add(actorId);
    await expect(service.ownDraft(actorId, pageId)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await expect(
      service.saveDraft({ actorId, pageId, expectedVersion: 1, ...input }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      service.selfPublishDraft({
        actorId,
        pageId,
        expectedVersion: 1,
        editSummary: 'Publish',
        policySnapshotHash: 'policy',
        correlationId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    expect(
      await fixture.prisma.researchDraft.findUniqueOrThrow({
        where: { id: draftId },
      }),
    ).toMatchObject({ document, version: 1 });
    expect(
      await fixture.prisma.researchRevision.count({ where: { pageId } }),
    ).toBe(0);
  });
  it('repairs stale derived fields from the published source before opening an editable draft', async () => {
    const actorId = await user(true);
    const { pageId } = await service.createDraft({
      actorId,
      ...content('repair-' + randomUUID()),
    });
    const { revisionId } = await service.selfPublishDraft({
      actorId,
      pageId,
      expectedVersion: 1,
      editSummary: 'Initial',
      policySnapshotHash: 'policy',
      correlationId: randomUUID(),
    });
    const before = await fixture.prisma.researchRevision.findUniqueOrThrow({
      where: { id: revisionId },
    });
    await fixture.prisma.researchRevision.update({
      where: { id: revisionId },
      data: { plainText: 'stale', searchText: 'stale' },
    });
    for (const contributor of [await user(), await user()]) {
      const { draftId } = await service.startDraft(contributor, pageId);
      expect(
        await fixture.prisma.researchDraft.findUniqueOrThrow({
          where: { id: draftId },
        }),
      ).toMatchObject({
        plainText: before.plainText,
        searchText: before.searchText,
        basePublishedRevisionId: revisionId,
      });
      expect(
        await fixture.prisma.researchRevision.findUniqueOrThrow({
          where: { id: revisionId },
        }),
      ).toEqual(before);
    }
    await fixture.prisma.researchRevision.update({
      where: { id: revisionId },
      data: { contentHash: '0'.repeat(64) },
    });
    await expect(
      service.startDraft(await user(), pageId),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });
});
