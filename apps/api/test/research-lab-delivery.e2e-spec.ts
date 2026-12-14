import { ResearchLabAuthorityAdapter } from '../src/modules/research-lab/infrastructure/research-lab-authority.adapter';
import { Permission } from '../src/core/authorization';
import { ModerationSanctionsService } from '../src/modules/moderation/infrastructure/prisma-moderation-sanctions';
import {
  EDITOR_VIEWER_DOCUMENT_PROJECTOR,
  type EditorViewerDocumentProjector,
} from '../src/modules/editor';
import { ResearchLabDelivery } from '../src/modules/research-lab/infrastructure/research-lab-delivery';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';
import { ResearchLabService } from '../src/modules/research-lab/infrastructure/prisma-research-lab-workflow';
import type { App } from 'supertest/types';
import type { Prisma } from '@prisma/client';
import { Client } from 'pg';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createEmptyEditorDocument } from '@dss/editor';
import {
  MEDIA_REFERENCED_FILES,
  type MediaReferencedFiles,
} from '@api/modules/media';
import { AppModule } from '../src/app.module';
import { PrismaService } from '@api/core/database';
import { EDITOR_CODE_HIGHLIGHTER } from '../src/modules/editor/application/contracts/editor-code-highlighter.interface';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';
import {
  elevateAdministrativeSession,
  grantAdministrativeAccess,
} from './helpers/admin-session.fixture';

type GraphqlEnvelope<T = Record<string, unknown>> = {
  data: T;
  errors: { message: string; extensions: { code: string } }[];
};
function payload<T = Record<string, unknown>>(response: {
  body: unknown;
}): GraphqlEnvelope<T> {
  return response.body as GraphqlEnvelope<T>;
}
describe('Research Lab public delivery (GraphQL)', () => {
  let app: INestApplication<App>;
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture({ captureQueries: true });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fixture.prisma)
      .overrideProvider(EDITOR_CODE_HIGHLIGHTER)
      .useValue({ highlight: () => Promise.resolve('') })
      .compile();
    app = module.createNestApplication();
    await app.init();
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  }, 30000);
  it('confirms only the current viewer-authorized publication fact for Activity', async () => {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `research-activity-${suffix}@dss.test`,
      username: `research-activity-${suffix}`,
      displayName: 'Research author',
      password: 'research-fixture-123',
    });
    const actorId = identity.user.id;
    await fixture.prisma.accessGroup.create({
      data: {
        key: `research-activity-guardian-${suffix}`,
        displayName: 'Research activity Guardian',
        createdById: actorId,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: { create: { subjectId: actorId, grantedById: actorId } },
      },
    });
    const service = app.get(ResearchLabService);
    const delivery = app.get(ResearchLabDelivery);
    const draft = await service.createDraft({
      actorId,
      title: 'Activity page',
      summary: '',
      proposedSlug: `activity-${suffix}`,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    await service.selfPublishDraft({
      actorId,
      pageId: draft.pageId,
      expectedVersion: draft.version,
      editSummary: 'Publish for Activity',
      correlationId: randomUUID(),
    });
    const first = await fixture.prisma.researchPublicationFact.findFirstOrThrow(
      {
        where: { pageId: draft.pageId },
        orderBy: { sequence: 'desc' },
      },
    );
    const reference = { pageId: draft.pageId, factId: first.id };
    const key = `${draft.pageId}:${first.id}`;
    await fixture.prisma.activityEntry.create({
      data: {
        sourceEventId: first.id,
        actorId,
        module: 'RESEARCH_LAB',
        action: 'RESEARCH_PAGE_PUBLISHED',
        subjectType: 'ResearchPage',
        subjectId: draft.pageId,
        visibility: 'PUBLIC',
        metadata: { factId: first.id },
        occurredAt: first.occurredAt,
      },
    });
    const feedSubjects = async (viewer: boolean) => {
      const field = viewer ? 'viewerActivityFeed' : 'publicActivityFeed';
      const response = request(app.getHttpServer()).post('/api/graphql');
      if (viewer)
        response.set('Authorization', `Bearer ${identity.tokens.accessToken}`);
      const result = payload<
        Record<string, { items: { subjectId: string }[] }>
      >(
        await response
          .send({
            query: `query { ${field}(input: { modules: ["RESEARCH_LAB"] }) { items { subjectId } } }`,
          })
          .expect(200),
      );
      expect(result.errors).toBeUndefined();
      return result.data[field].items.map((item) => item.subjectId);
    };
    expect(await delivery.visiblePublications(null, [reference])).toEqual(
      new Set([key]),
    );
    expect(await feedSubjects(false)).toEqual([draft.pageId]);
    await fixture.prisma.researchPage.update({
      where: { id: draft.pageId },
      data: { visibility: 'MEMBERS' },
    });
    expect(await delivery.visiblePublications(null, [reference])).toEqual(
      new Set(),
    );
    expect(await feedSubjects(false)).toEqual([]);
    expect(await delivery.visiblePublications(actorId, [reference])).toEqual(
      new Set([key]),
    );
    expect(await feedSubjects(true)).toEqual([draft.pageId]);
    await service.archive({
      actorId,
      pageId: draft.pageId,
      expectedPublicationGeneration: 1,
      correlationId: randomUUID(),
    });
    expect(await delivery.visiblePublications(actorId, [reference])).toEqual(
      new Set(),
    );
    expect(await feedSubjects(true)).toEqual([]);
    await service.restore({
      actorId,
      pageId: draft.pageId,
      expectedPublicationGeneration: 1,
      correlationId: randomUUID(),
    });
    const restored =
      await fixture.prisma.researchPublicationFact.findFirstOrThrow({
        where: { pageId: draft.pageId },
        orderBy: { sequence: 'desc' },
      });
    expect(restored).toMatchObject({
      action: 'QUALIFY',
      cause: 'RESTORED',
      sourceRevisionId: first.sourceRevisionId,
    });
    expect(
      await delivery.visiblePublications(actorId, [
        reference,
        { pageId: draft.pageId, factId: restored.id },
      ]),
    ).toEqual(new Set([`${draft.pageId}:${restored.id}`]));
    expect(await feedSubjects(true)).toEqual([]);
    await fixture.prisma.activityEntry.create({
      data: {
        sourceEventId: restored.id,
        actorId,
        module: 'RESEARCH_LAB',
        action: 'RESEARCH_PAGE_RESTORED',
        subjectType: 'ResearchPage',
        subjectId: draft.pageId,
        visibility: 'PUBLIC',
        metadata: { factId: restored.id },
        occurredAt: restored.occurredAt,
      },
    });
    expect(await feedSubjects(true)).toEqual([draft.pageId]);
  });
  it('serves only files in a viewer-visible published revision', async () => {
    const suffix = randomUUID();
    const member = await app.get(AuthenticationPresentationService).register({
      email: `research-file-${suffix}@dss.test`,
      username: `research-file-${suffix}`,
      displayName: 'File reader',
      password: 'research-fixture-123',
    });
    const pageId = randomUUID();
    const target = await fixture.prisma.interactionTarget.create({
      data: {
        kind: 'research-lab.page',
        ownerModule: 'research-lab',
        ownerType: 'ResearchPage',
        ownerId: pageId,
      },
    });
    await fixture.prisma.researchPage.create({
      data: {
        id: pageId,
        creatorId: member.user.id,
        interactionTargetId: target.id,
        slug: `file-${suffix}`,
        visibility: 'MEMBERS',
        allowIndexing: false,
      },
    });
    const key = randomUUID();
    const media = await fixture.prisma.media.create({
      data: {
        ownerId: member.user.id,
        kind: 'IMAGE',
        status: 'READY',
        visibility: 'PRIVATE',
        storageProvider: 'LOCAL',
        bucket: 'research-file-fixture',
        storageKey: key,
        originalFilename: 'cover.png',
        mimeType: 'image/png',
        extension: 'png',
        size: 3,
        checksum: key,
      },
    });
    const gatedKey = randomUUID();
    const gatedMedia = await fixture.prisma.media.create({
      data: {
        ownerId: member.user.id,
        kind: 'IMAGE',
        status: 'READY',
        visibility: 'PRIVATE',
        storageProvider: 'LOCAL',
        bucket: 'research-file-fixture',
        storageKey: gatedKey,
        originalFilename: 'gated.png',
        mimeType: 'image/png',
        extension: 'png',
        size: 3,
        checksum: gatedKey,
      },
    });
    const gate = await fixture.prisma.contentGate.create({
      data: {
        ownerId: member.user.id,
        operator: 'ALL',
        requirements: {
          create: { kind: 'GROUP', groupKey: 'group:research-private' },
        },
      },
    });
    const wiki = createEmptyEditorDocument('WIKI');
    wiki.content.content = [
      {
        type: 'attachment',
        attrs: { mediaId: gatedMedia.id, label: 'gated.png', gateId: gate.id },
      },
    ];
    const revision = await fixture.prisma.researchRevision.create({
      data: {
        pageId,
        number: 1,
        authorId: member.user.id,
        state: 'PUBLISHED',
        title: 'File page',
        summary: '',
        proposedSlug: `file-${suffix}`,
        document: wiki as unknown as Prisma.InputJsonValue,
        plainText: '',
        searchText: '',
        editSummary: 'Initial',
        contentHash: 'f'.repeat(64),
        coverMediaId: media.id,
      },
    });
    await fixture.prisma.mediaReference.create({
      data: {
        mediaId: media.id,
        targetType: 'ResearchRevision',
        targetId: revision.id,
        purpose: 'research-lab.revision',
        createdBy: member.user.id,
      },
    });
    await fixture.prisma.mediaReference.create({
      data: {
        mediaId: gatedMedia.id,
        targetType: 'ResearchRevision',
        targetId: revision.id,
        purpose: 'research-lab.revision',
        createdBy: member.user.id,
      },
    });
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: {
        state: 'ACTIVE',
        publishedRevisionId: revision.id,
        publicationGeneration: 1,
        firstPublishedAt: new Date(),
        lastPublishedAt: new Date(),
      },
    });
    const reader = app.get<MediaReferencedFiles>(MEDIA_REFERENCED_FILES);
    const open = jest.spyOn(reader, 'open').mockImplementation((query) => {
      if (query.targetId !== revision.id || query.mediaId !== media.id)
        return Promise.resolve(null);
      return Promise.resolve({
        content: Buffer.from('png'),
        mimeType: 'image/png',
        checksum: key,
        filename: 'cover.png',
      });
    });
    const route = `/research-lab/pages/${pageId}/files/${media.id}`;
    try {
      await request(app.getHttpServer()).get(route).expect(404);
      await request(app.getHttpServer())
        .get(route)
        .set('Authorization', 'Bearer invalid')
        .expect(404);
      expect(open).not.toHaveBeenCalled();
      const visible = await request(app.getHttpServer())
        .get(route)
        .set('Authorization', `Bearer ${member.tokens.accessToken}`)
        .expect(200);
      expect(visible.body).toEqual(Buffer.from('png'));
      expect(visible.headers['cache-control']).toBe('private, no-store');
      const metadata = payload<{ researchPage: { coverMediaId: string } }>(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', `Bearer ${member.tokens.accessToken}`)
          .send({
            query: 'query($id:ID!){researchPage(id:$id){coverMediaId}}',
            variables: { id: pageId },
          })
          .expect(200),
      );
      expect(metadata.errors).toBeUndefined();
      expect(metadata.data.researchPage.coverMediaId).toBe(media.id);
      expect(open).toHaveBeenCalledWith(
        expect.objectContaining({
          targetType: 'ResearchRevision',
          targetId: revision.id,
          mediaId: media.id,
        }),
      );
      open.mockClear();
      await request(app.getHttpServer())
        .get(`/research-lab/pages/${pageId}/files/${gatedMedia.id}`)
        .set('Authorization', `Bearer ${member.tokens.accessToken}`)
        .expect(404);
      expect(open).not.toHaveBeenCalled();
      await request(app.getHttpServer())
        .get(`/research-lab/pages/${pageId}/files/${randomUUID()}`)
        .set('Authorization', `Bearer ${member.tokens.accessToken}`)
        .expect(404);
      expect(open).not.toHaveBeenCalled();
      await fixture.prisma.researchPage.update({
        where: { id: pageId },
        data: {
          state: 'TOMBSTONED',
          tombstonedAt: new Date(),
          tombstonedById: member.user.id,
          tombstoneReason: 'Hidden during file delivery test',
        },
      });
      await request(app.getHttpServer())
        .get(route)
        .set('Authorization', `Bearer ${member.tokens.accessToken}`)
        .expect(404);
      expect(open).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
    }
  });
  it('lists active categories in stable order without exposing children of inactive parents', async () => {
    const suffix = randomUUID();
    const root = await fixture.prisma.researchCategory.create({
      data: { name: 'Root', slug: 'root-' + suffix, sortOrder: 2 },
    });
    const child = await fixture.prisma.researchCategory.create({
      data: {
        name: 'Child',
        slug: 'child-' + suffix,
        parentId: root.id,
        sortOrder: 1,
      },
    });
    const inactive = await fixture.prisma.researchCategory.create({
      data: { name: 'Inactive', slug: 'inactive-' + suffix, isActive: false },
    });
    await fixture.prisma.researchCategory.create({
      data: {
        name: 'Hidden child',
        slug: 'hidden-' + suffix,
        parentId: inactive.id,
      },
    });
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: 'query{researchCategories{id parentId name slug sortOrder}}',
      })
      .expect(200);
    expect(payload(response).errors).toBeUndefined();
    expect(payload(response).data.researchCategories).toEqual([
      expect.objectContaining({ id: child.id, parentId: root.id }),
      expect.objectContaining({ id: root.id, parentId: null }),
    ]);
  });
  it('replaces typed internal links atomically and hides inaccessible targets', async () => {
    const suffix = randomUUID();
    const organizer = await app
      .get(AuthenticationPresentationService)
      .register({
        email: `research-links-${suffix}@dss.test`,
        username: `research-links-${suffix}`,
        displayName: 'Link organizer',
        password: 'research-fixture-123',
      });
    const permission = await fixture.prisma.permission.findUniqueOrThrow({
      where: { key: Permission.ResearchLabOrganize },
    });
    await fixture.prisma.userPermission.create({
      data: { userId: organizer.user.id, permissionId: permission.id },
    });
    const page = async (visibility: 'PUBLIC' | 'MEMBERS', title: string) => {
      const id = randomUUID();
      const target = await fixture.prisma.interactionTarget.create({
        data: {
          kind: 'research-lab.page',
          ownerModule: 'research-lab',
          ownerType: 'ResearchPage',
          ownerId: id,
        },
      });
      await fixture.prisma.researchPage.create({
        data: {
          id,
          creatorId: organizer.user.id,
          interactionTargetId: target.id,
          slug: `link-${id}`,
          visibility,
          allowIndexing: false,
        },
      });
      const revision = await fixture.prisma.researchRevision.create({
        data: {
          pageId: id,
          number: 1,
          authorId: organizer.user.id,
          state: 'PUBLISHED',
          title,
          summary: '',
          proposedSlug: `link-${id}`,
          document: createEmptyEditorDocument(
            'WIKI',
          ) as unknown as Prisma.InputJsonValue,
          plainText: '',
          searchText: '',
          editSummary: 'Initial',
          contentHash: id.replaceAll('-', '').padEnd(64, '0').slice(0, 64),
        },
      });
      await fixture.prisma.researchPage.update({
        where: { id },
        data: {
          state: 'ACTIVE',
          publishedRevisionId: revision.id,
          publicationGeneration: 1,
          firstPublishedAt: new Date(),
          lastPublishedAt: new Date(),
        },
      });
      return { id, slug: `link-${id}` };
    };
    const source = await page('PUBLIC', 'Source');
    const publicTarget = await page('PUBLIC', 'Public target');
    const memberTarget = await page('MEMBERS', 'Member target');
    const links = [
      { targetPageId: publicTarget.id, type: 'RELATED', anchorText: 'Public' },
      {
        targetPageId: memberTarget.id,
        type: 'PREREQUISITE',
        anchorText: 'Members',
      },
    ];
    const mutate = (expected: unknown[], requested: unknown[]) =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', `Bearer ${organizer.tokens.accessToken}`)
        .send({
          query:
            'mutation($input:ResearchReplaceInternalLinksInput!){replaceResearchInternalLinks(input:$input){sourcePageId count}}',
          variables: {
            input: { sourcePageId: source.id, expected, links: requested },
          },
        })
        .expect(200);
    const created = payload(await mutate([], links));
    expect(created.errors).toBeUndefined();
    expect(created.data.replaceResearchInternalLinks).toEqual({
      sourcePageId: source.id,
      count: 2,
    });
    const query = (token?: string) => {
      const call = request(app.getHttpServer()).post('/api/graphql');
      if (token) call.set('Authorization', `Bearer ${token}`);
      return call
        .send({
          query:
            'query($pageId:ID!){researchInternalLinks(pageId:$pageId){type anchorText position target{id slug title}}}',
          variables: { pageId: source.id },
        })
        .expect(200);
    };
    type InternalLinksData = {
      researchInternalLinks: Array<{
        type: string;
        target: { id: string; slug: string };
      }>;
    };
    const guest = payload<InternalLinksData>(await query());
    expect(guest.errors).toBeUndefined();
    expect(guest.data.researchInternalLinks).toHaveLength(1);
    expect(guest.data.researchInternalLinks[0]?.type).toBe('RELATED');
    expect(guest.data.researchInternalLinks[0]?.target.id).toBe(
      publicTarget.id,
    );
    expect(
      payload<InternalLinksData>(await query(organizer.tokens.accessToken)).data
        .researchInternalLinks,
    ).toHaveLength(2);
    const movedSlug = `moved-${suffix}`;
    await fixture.prisma.researchPage.update({
      where: { id: publicTarget.id },
      data: { slug: movedSlug },
    });
    expect(
      payload<InternalLinksData>(await query()).data.researchInternalLinks[0]
        .target.slug,
    ).toBe(movedSlug);
    expect(payload(await mutate([], [])).errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    expect(
      payload(
        await mutate(links, [
          { targetPageId: source.id, type: 'RELATED', anchorText: 'Self' },
        ]),
      ).errors[0].extensions.code,
    ).toBe('BAD_USER_INPUT');
    const competing = await Promise.all([
      mutate(links, []),
      mutate(links, [
        {
          targetPageId: publicTarget.id,
          type: 'SEE_ALSO',
          anchorText: 'Competing update',
        },
      ]),
    ]);
    const outcomes = competing.map((response) => payload(response));
    expect(outcomes.filter(({ errors }) => !errors)).toHaveLength(1);
    expect(
      outcomes.filter(
        ({ errors }) => errors?.[0].extensions.code === 'CONFLICT',
      ),
    ).toHaveLength(1);
    expect(
      await fixture.prisma.auditRecord.count({
        where: {
          action: 'research_lab.internal_links_replaced',
          targetId: source.id,
        },
      }),
    ).toBe(2);
    expect(
      await fixture.prisma.outboxEvent.count({
        where: {
          eventName: 'research-lab.internal-links.replaced.v1',
          aggregateId: source.id,
        },
      }),
    ).toBe(2);
  });
  it('delivers paginated historical contributors only while the page is visible', async () => {
    const suffix = randomUUID();
    const register = (label: string) =>
      app.get(AuthenticationPresentationService).register({
        email: `${label}-${suffix}@dss.test`,
        username: `${label}-${suffix}`,
        displayName: label,
        password: 'research-fixture-123',
      });
    const first = await register('contributor-first');
    const second = await register('contributor-second');
    const pageId = randomUUID();
    const target = await fixture.prisma.interactionTarget.create({
      data: {
        kind: 'research-lab.page',
        ownerModule: 'research-lab',
        ownerType: 'ResearchPage',
        ownerId: pageId,
      },
    });
    await fixture.prisma.researchPage.create({
      data: {
        id: pageId,
        creatorId: first.user.id,
        interactionTargetId: target.id,
        slug: `contributors-${suffix}`,
        allowIndexing: false,
      },
    });
    const revision = await fixture.prisma.researchRevision.create({
      data: {
        pageId,
        number: 1,
        authorId: first.user.id,
        state: 'PUBLISHED',
        title: 'Contributor page',
        summary: '',
        proposedSlug: `contributors-${suffix}`,
        document: createEmptyEditorDocument(
          'WIKI',
        ) as unknown as Prisma.InputJsonValue,
        plainText: '',
        searchText: '',
        editSummary: 'Initial',
        contentHash: 'c'.repeat(64),
      },
    });
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: {
        state: 'ACTIVE',
        publishedRevisionId: revision.id,
        publicationGeneration: 1,
        firstPublishedAt: new Date(),
        lastPublishedAt: new Date(),
      },
    });
    const firstAcceptedAt = new Date(Date.now() - 1000);
    await fixture.prisma.researchPageContributor.createMany({
      data: [
        {
          pageId,
          contributorId: first.user.id,
          firstRevisionId: revision.id,
          latestRevisionId: revision.id,
          acceptedRevisionCount: 1,
          firstAcceptedAt,
          lastAcceptedAt: firstAcceptedAt,
        },
        {
          pageId,
          contributorId: second.user.id,
          firstRevisionId: randomUUID(),
          latestRevisionId: randomUUID(),
          acceptedRevisionCount: 2,
          firstAcceptedAt: new Date(),
          lastAcceptedAt: new Date(),
        },
      ],
    });
    const query = `query($pageId:ID!,$offset:Int!,$limit:Int!){
      researchPageContributors(pageId:$pageId,offset:$offset,limit:$limit){
        total offset limit items{contributorId acceptedRevisionCount profile{id username displayName}}
      }
    }`;
    const read = (offset: number) =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .send({ query, variables: { pageId, offset, limit: 1 } })
        .expect(200);
    const firstPage = payload<{
      researchPageContributors: {
        total: number;
        offset: number;
        limit: number;
        items: {
          contributorId: string;
          acceptedRevisionCount: number;
          profile: { id: string; username: string; displayName: string };
        }[];
      };
    }>(await read(0));
    expect(firstPage.errors).toBeUndefined();
    expect(firstPage.data.researchPageContributors).toEqual({
      total: 2,
      offset: 0,
      limit: 1,
      items: [
        {
          contributorId: second.user.id,
          acceptedRevisionCount: 2,
          profile: {
            id: second.user.id,
            username: second.user.username,
            displayName: 'contributor-second',
          },
        },
      ],
    });
    const secondPage = payload<{
      researchPageContributors: { total: number; items: unknown[] };
    }>(await read(1));
    expect(secondPage.data.researchPageContributors.total).toBe(2);
    expect(secondPage.data.researchPageContributors.items).toHaveLength(1);
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: {
        state: 'TOMBSTONED',
        tombstonedAt: new Date(),
        tombstonedById: first.user.id,
        tombstoneReason: 'Contributor visibility regression',
      },
    });
    const hidden = payload<{
      researchPageContributors: { total: number; items: unknown[] };
    }>(await read(0));
    expect(hidden.data.researchPageContributors).toEqual({
      total: 0,
      offset: 0,
      limit: 1,
      items: [],
    });
  });
  it('requires organization permission and rejects duplicate roots and category cycles', async () => {
    const suffix = randomUUID();
    const member = await app.get(AuthenticationPresentationService).register({
      email: `research-organizer-${suffix}@dss.test`,
      username: 'organizer-' + suffix,
      displayName: 'Organizer',
      password: 'research-fixture-123',
    });
    // Holds the caller's authority: the bearer token until elevation below.
    let caller: Record<string, string> = {
      Authorization: 'Bearer ' + member.tokens.accessToken,
    };
    const send = async (query: string, input: Record<string, unknown>) => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .set(caller)
        .send({ query, variables: { input } })
        .expect(200);
      return payload<{
        createResearchCategory: { id: string; parentId: string | null };
        updateResearchCategory: { id: string; parentId: string | null };
      }>(response);
    };
    const create =
      'mutation($input:ResearchCreateCategoryInput!){createResearchCategory(input:$input){id parentId}}';
    const update =
      'mutation($input:ResearchUpdateCategoryInput!){updateResearchCategory(input:$input){id parentId}}';
    const rootInput = { name: 'Root', slug: 'root-' + suffix };
    expect((await send(create, rootInput)).errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    const permission = await fixture.prisma.permission.findUniqueOrThrow({
      where: { key: Permission.ResearchLabOrganize },
    });
    await fixture.prisma.userPermission.create({
      data: { userId: member.user.id, permissionId: permission.id },
    });
    // Research category administration is admin-only: eligible administrator,
    // elevated through the real mutation and CSRF token.
    await grantAdministrativeAccess(fixture.prisma, member.user.id, {
      eligible: true,
    });
    const session = await elevateAdministrativeSession(
      app,
      member.tokens.accessToken,
      'research-fixture-123',
    );
    caller = session.headers();
    const root = await send(create, rootInput);
    expect(root.errors).toBeUndefined();
    expect(root.data.createResearchCategory.parentId).toBeNull();
    expect((await send(create, rootInput)).errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    const child = await send(create, {
      name: 'Child',
      slug: 'child-' + suffix,
      parentId: root.data.createResearchCategory.id,
    });
    expect(child.errors).toBeUndefined();
    expect(
      (
        await send(update, {
          id: root.data.createResearchCategory.id,
          parentId: child.data.createResearchCategory.id,
        })
      ).errors[0].extensions.code,
    ).toBe('BAD_USER_INPUT');
    expect(
      (
        await send(update, {
          id: child.data.createResearchCategory.id,
          parentId: null,
        })
      ).data.updateResearchCategory.parentId,
    ).toBeNull();
    expect(
      await fixture.prisma.auditRecord.count({
        where: {
          targetType: 'ResearchCategory',
          targetId: root.data.createResearchCategory.id,
        },
      }),
    ).toBe(1);
    expect(
      await fixture.prisma.outboxEvent.count({
        where: { eventName: 'research-lab.category.created.v1' },
      }),
    ).toBeGreaterThanOrEqual(1);
  });
  it('creates ordered containers without exposing restricted chapters', async () => {
    const suffix = randomUUID();
    const member = await app.get(AuthenticationPresentationService).register({
      email: `research-container-${suffix}@dss.test`,
      username: 'container-' + suffix,
      displayName: 'Container editor',
      password: 'research-fixture-123',
    });
    const permission = await fixture.prisma.permission.findUniqueOrThrow({
      where: { key: Permission.ResearchLabOrganize },
    });
    await fixture.prisma.userPermission.create({
      data: { userId: member.user.id, permissionId: permission.id },
    });
    await fixture.prisma.accessGroup.create({
      data: {
        key: 'guardian-' + suffix,
        displayName: 'Research Guardian',
        createdById: member.user.id,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: {
          create: { subjectId: member.user.id, grantedById: member.user.id },
        },
      },
    });
    const service = app.get(ResearchLabService);
    const first = await service.createDraft({
      actorId: member.user.id,
      title: 'Open chapter',
      summary: '',
      proposedSlug: 'open-' + suffix,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    const second = await service.createDraft({
      actorId: member.user.id,
      title: 'Restricted chapter',
      summary: '',
      proposedSlug: 'restricted-' + suffix,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    for (const draft of [first, second]) {
      await service.selfPublishDraft({
        ...draft,
        actorId: member.user.id,
        expectedVersion: draft.version,
        editSummary: 'Published',
        correlationId: randomUUID(),
      });
    }
    await fixture.prisma.researchPage.updateMany({
      where: { id: { in: [first.pageId, second.pageId] } },
      data: { allowIndexing: false },
    });
    await fixture.prisma.researchPage.update({
      where: { id: second.pageId },
      data: { visibility: 'MEMBERS' },
    });
    const send = async (query: string, input: Record<string, unknown>) =>
      payload<{
        createResearchManual: { id: string };
        createResearchCollection: { id: string };
      }>(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', 'Bearer ' + member.tokens.accessToken)
          .send({ query, variables: { input } })
          .expect(200),
      );
    const input = {
      language: 'uk',
      slug: 'manual-' + suffix,
      title: 'Manual',
      pageIds: [first.pageId, second.pageId],
    };
    const created = await send(
      'mutation($input:ResearchCreateContainerInput!){createResearchManual(input:$input){id}}',
      input,
    );
    expect(created.errors).toBeUndefined();
    expect(
      (
        await send(
          'mutation($input:ResearchCreateContainerInput!){createResearchManual(input:$input){id}}',
          input,
        )
      ).errors[0].extensions.code,
    ).toBe('CONFLICT');
    const collection = await send(
      'mutation($input:ResearchCreateContainerInput!){createResearchCollection(input:$input){id}}',
      { ...input, slug: 'collection-' + suffix },
    );
    expect(collection.errors).toBeUndefined();
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query{researchManuals{id chapters{page{id}}} researchCollections{id items{page{id}}}}',
      })
      .expect(200);
    const data = payload<{
      researchManuals: { id: string; chapters: { page: { id: string } }[] }[];
      researchCollections: { id: string; items: { page: { id: string } }[] }[];
    }>(response).data;
    expect(
      data.researchManuals.find(
        (row) => row.id === created.data.createResearchManual.id,
      )?.chapters,
    ).toEqual([{ page: { id: first.pageId } }]);
    expect(
      data.researchCollections.find(
        (row) => row.id === collection.data.createResearchCollection.id,
      )?.items,
    ).toEqual([{ page: { id: first.pageId } }]);
    expect(
      await fixture.prisma.auditRecord.count({
        where: {
          targetType: 'ResearchManual',
          targetId: created.data.createResearchManual.id,
        },
      }),
    ).toBe(1);
    expect(
      await fixture.prisma.outboxEvent.count({
        where: { eventName: 'research-lab.collection.created.v1' },
      }),
    ).toBeGreaterThanOrEqual(1);
    expect(
      (
        await send(
          'mutation($input:ResearchCreateContainerInput!){createResearchManual(input:$input){id}}',
          {
            ...input,
            slug: 'duplicates-' + suffix,
            pageIds: [first.pageId, first.pageId],
          },
        )
      ).errors[0].extensions.code,
    ).toBe('BAD_USER_INPUT');
    const reordered = [second.pageId, first.pageId];
    const reorderManual =
      'mutation($input:ResearchReorderContainerInput!){reorderResearchManual(input:$input){id}}';
    const reorderCollection =
      'mutation($input:ResearchReorderContainerInput!){reorderResearchCollection(input:$input){id}}';
    const manualOrder = {
      id: created.data.createResearchManual.id,
      expectedPageIds: input.pageIds,
      pageIds: reordered,
    };
    const collectionOrder = {
      ...manualOrder,
      id: collection.data.createResearchCollection.id,
    };
    expect((await send(reorderManual, manualOrder)).errors).toBeUndefined();
    expect(
      (await send(reorderCollection, collectionOrder)).errors,
    ).toBeUndefined();
    expect(
      (await send(reorderManual, manualOrder)).errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      (
        await fixture.prisma.researchManualChapter.findMany({
          where: { manualId: manualOrder.id },
          orderBy: { position: 'asc' },
          select: { pageId: true },
        })
      ).map((row) => row.pageId),
    ).toEqual(reordered);
    expect(
      (
        await fixture.prisma.researchCollectionItem.findMany({
          where: { collectionId: collectionOrder.id },
          orderBy: { position: 'asc' },
          select: { pageId: true },
        })
      ).map((row) => row.pageId),
    ).toEqual(reordered);
    expect(
      await fixture.prisma.auditRecord.count({
        where: { targetType: 'ResearchManual', targetId: manualOrder.id },
      }),
    ).toBe(2);
  });
  it('removes the entire result and its count after an audience change', async () => {
    const id = randomUUID(),
      author = randomUUID(),
      slug = 'wiki-' + id,
      term = 'Дослідження';
    await fixture.prisma.user.create({
      data: {
        id: author,
        email: author + '@dss.test',
        username: author,
        passwordHash: 'fixture',
      },
    });
    const target = await fixture.prisma.interactionTarget.create({
      data: {
        kind: 'research-lab.page',
        ownerModule: 'research-lab',
        ownerType: 'ResearchPage',
        ownerId: id,
      },
    });
    await fixture.prisma.researchPage.create({
      data: { id, slug, creatorId: author, interactionTargetId: target.id },
    });
    const gate = await fixture.prisma.contentGate.create({
      data: {
        ownerId: author,
        operator: 'ALL',
        requirements: { create: { kind: 'GROUP', groupKey: 'group:editors' } },
      },
    });
    const hidden = 'private-block-' + id;
    const wiki = createEmptyEditorDocument('WIKI');
    wiki.content.content = [
      {
        type: 'contentGate',
        attrs: { gateId: gate.id },
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: hidden }] },
        ],
      },
    ];
    const revision = await fixture.prisma.researchRevision.create({
      data: {
        pageId: id,
        number: 1,
        authorId: author,
        title: term,
        summary: 'Summary',
        proposedSlug: slug,
        document: wiki as unknown as Prisma.InputJsonValue,
        plainText: '',
        searchText: '',
        editSummary: 'Initial',
        contentHash: 'a'.repeat(64),
        state: 'PUBLISHED',
      },
    });
    const now = new Date();
    await fixture.prisma.researchPage.update({
      where: { id },
      data: {
        state: 'ACTIVE',
        publishedRevisionId: revision.id,
        firstPublishedAt: now,
        lastPublishedAt: now,
        publicationGeneration: 1,
      },
    });
    const gatedSeo = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query($id:ID!){researchPageSeo(pageId:$id){title} researchSitemap{id}}',
        variables: { id },
      })
      .expect(200);
    expect(gatedSeo.body).toMatchObject({
      data: { researchPageSeo: null, researchSitemap: [] },
    });
    const read = async () => {
      const res = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query:
            'query($id:ID!,$term:String!){ researchPage(id:$id){id interactionTargetId title} researchRevisionHistory(pageId:$id){id} search(term:$term,source:RESEARCH_LAB){items{id revisionId source} total categories{slug total}} }',
          variables: { id, term: term.toLowerCase() },
        })
        .expect(200);
      expect(payload(res).errors).toBeUndefined();
      return payload(res).data;
    };
    expect(await read()).toEqual({
      researchPage: { id, interactionTargetId: target.id, title: term },
      researchRevisionHistory: [],
      search: {
        items: [{ id, revisionId: revision.id, source: 'RESEARCH_LAB' }],
        total: 1,
        categories: [],
      },
    });
    const guestDiff = async () => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query:
            'query($page:ID!,$revision:ID!){researchRevisionDiff(pageId:$page,from:$revision,to:$revision){fromDocumentJson toDocumentJson}}',
          variables: { page: id, revision: revision.id },
        })
        .expect(200);
      return payload<{
        researchRevisionDiff: {
          fromDocumentJson: string;
          toDocumentJson: string;
        } | null;
      }>(response);
    };
    const publicDiff = await guestDiff();
    expect(publicDiff.errors).toBeUndefined();
    expect(publicDiff.data.researchRevisionDiff).not.toBeNull();
    expect(JSON.stringify(publicDiff.data.researchRevisionDiff)).not.toContain(
      hidden,
    );
    const member = await app.get(AuthenticationPresentationService).register({
      email: 'viewer-' + id + '@dss.test',
      username: 'viewer-' + id,
      displayName: 'Viewer',
      password: 'research-fixture-123',
    });
    const currentAudience = async () => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({
          query:
            'query($id:ID!){researchPageAudience(pageId:$id){visibility groupKeys}}',
          variables: { id },
        })
        .expect(200);
      return payload(response);
    };
    expect((await currentAudience()).errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    const restrict = async () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({
          query:
            'mutation($id:ID!){setResearchPageAudience(pageId:$id,visibility:MEMBERS){visibility groupKeys}}',
          variables: { id },
        })
        .expect(200);
    expect(payload(await restrict()).errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    const permission = await fixture.prisma.permission.upsert({
      where: { key: 'research-lab.moderate' },
      update: {},
      create: {
        key: 'research-lab.moderate',
        label: 'Research Lab moderation',
      },
    });
    await fixture.prisma.userPermission.create({
      data: { userId: member.user.id, permissionId: permission.id },
    });
    expect(await currentAudience()).toEqual({
      data: { researchPageAudience: { visibility: 'PUBLIC', groupKeys: [] } },
    });
    expect(payload(await restrict())).toEqual({
      data: {
        setResearchPageAudience: { visibility: 'MEMBERS', groupKeys: [] },
      },
    });
    expect(await read()).toEqual({
      researchPage: null,
      researchRevisionHistory: [],
      search: { items: [], total: 0, categories: [] },
    });
    const childId = randomUUID();
    const childTarget = await fixture.prisma.interactionTarget.create({
      data: {
        kind: 'comment',
        ownerModule: 'interactions',
        ownerType: 'Comment',
        ownerId: childId,
      },
    });
    await fixture.prisma.comment.create({
      data: {
        id: childId,
        authorId: author,
        interactionTargetId: target.id,
        reactionTargetId: childTarget.id,
        body: 'Synthetic comment',
        searchText: 'Synthetic comment',
        document: createEmptyEditorDocument(
          'COMMENT',
        ) as unknown as Prisma.InputJsonValue,
      },
    });
    await expect(
      app.get(ResearchLabService).startDraft(member.user.id, id),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    const hiddenSearch = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', 'Bearer ' + member.tokens.accessToken)
      .send({
        query:
          'query($id:ID!,$term:String!){researchPage(id:$id){documentJson} search(term:$term,source:RESEARCH_LAB){total items{id} categories{slug}}}',
        variables: { id, term: hidden },
      })
      .expect(200);
    expect(
      payload<{ researchPage: { documentJson: string }; search: unknown }>(
        hiddenSearch,
      ).errors,
    ).toBeUndefined();
    expect(
      payload<{ researchPage: { documentJson: string }; search: unknown }>(
        hiddenSearch,
      ).data.researchPage.documentJson,
    ).not.toContain(hidden);
    expect(
      payload<{ researchPage: { documentJson: string }; search: unknown }>(
        hiddenSearch,
      ).data.search,
    ).toEqual({
      total: 0,
      items: [],
      categories: [],
    });
    const discover = async (targetId: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({
          query: 'query($id:ID!){interactionTarget(id:$id){ownerId}}',
          variables: { id: targetId },
        })
        .expect(200);
      return payload(res);
    };
    const access = async (targetId: string, capability = 'READ') => {
      const res = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({
          query:
            'query($id:ID!,$capability:InteractionCapability!){interactionTargetAccess(targetId:$id,capability:$capability){allowed target{ownerId}}}',
          variables: { id: targetId, capability },
        })
        .expect(200);
      return payload(res);
    };
    expect(await discover(childTarget.id)).toEqual({
      data: { interactionTarget: { ownerId: childId } },
    });
    expect(await access(childTarget.id)).toEqual({
      data: {
        interactionTargetAccess: {
          allowed: true,
          target: { ownerId: childId },
        },
      },
    });
    const vote = async (targetId: string, kind: 'UPVOTE' | 'DOWNVOTE') =>
      payload(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', 'Bearer ' + member.tokens.accessToken)
          .send({
            query:
              'mutation($input:SetReactionInput!){setReaction(input:$input){changed summary{score total}}}',
            variables: { input: { interactionTargetId: targetId, kind } },
          })
          .expect(200),
      );
    await app
      .get(ResearchLabService)
      .setInteractionSetting(member.user.id, id, 'allowRating', false);
    expect((await vote(target.id, 'UPVOTE')).errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    expect(await vote(childTarget.id, 'UPVOTE')).toEqual({
      data: { setReaction: { changed: true, summary: { score: 1, total: 1 } } },
    });
    await fixture.prisma.interactionTarget.update({
      where: { id: target.id },
      data: { status: 'LOCKED' },
    });
    expect((await access(childTarget.id)).data).toMatchObject({
      interactionTargetAccess: { allowed: true },
    });
    expect((await access(childTarget.id, 'REACT')).data).toMatchObject({
      interactionTargetAccess: { allowed: false },
    });
    expect(
      (await vote(childTarget.id, 'DOWNVOTE')).errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    const summary = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', 'Bearer ' + member.tokens.accessToken)
      .send({
        query:
          'query($id:ID!){reactionSummary(interactionTargetId:$id){score total viewerReaction}}',
        variables: { id: childTarget.id },
      })
      .expect(200);
    expect(payload(summary)).toEqual({
      data: {
        reactionSummary: { score: 1, total: 1, viewerReaction: 'UPVOTE' },
      },
    });
    await fixture.prisma.interactionTarget.update({
      where: { id: target.id },
      data: { status: 'ACTIVE' },
    });
    expect((await access(childTarget.id, 'REACT')).data).toMatchObject({
      interactionTargetAccess: { allowed: true },
    });
    const delivery = app.get(ResearchLabDelivery);
    expect(await delivery.history(author, id, 0, 10)).toEqual([
      expect.objectContaining({ publicationDecision: null }),
    ]);
    const decision = {
      pageId: id,
      revisionId: revision.id,
      actorId: author,
      policySnapshotHash: 'a'.repeat(64),
      auditCorrelationId: randomUUID(),
    };
    await fixture.prisma.researchReviewDecision.createMany({
      data: [
        { ...decision, action: 'PUBLISHED' },
        {
          ...decision,
          action: 'RESTORED',
          reason: 'Private moderation reason',
        },
      ],
    });
    const [entry] = await delivery.history(author, id, 0, 10);
    expect(entry.publicationDecision).toBe('PUBLISHED');
    expect(entry).not.toHaveProperty('reviewDecisions');
    expect(await delivery.history(null, id, 0, 10)).toEqual([]);
    expect(await delivery.permits(id, target.id, author, 'READ')).toBe(true);
    await fixture.prisma.researchPage.update({
      where: { id },
      data: {
        state: 'TOMBSTONED',
        visibility: 'PUBLIC',
        tombstonedAt: new Date(),
        tombstonedById: author,
        tombstoneReason: 'Removal',
      },
    });
    expect(await read()).toEqual({
      researchPage: null,
      researchRevisionHistory: [],
      search: { items: [], total: 0, categories: [] },
    });
    for (const targetId of [target.id, childTarget.id]) {
      for (const lookup of [discover, access]) {
        const result = await lookup(targetId);
        expect(result.data).toBeNull();
        expect(result.errors[0].message).toBe(
          'Interaction target was not found.',
        );
      }
      const view = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query:
            'mutation($input:RecordViewInput!){recordInteractionView(input:$input){viewCount}}',
          variables: {
            input: { interactionTargetId: targetId, visitorId: randomUUID() },
          },
        })
        .expect(200);
      expect(payload(view).data).toBeNull();
      expect(payload(view).errors[0].extensions.code).toBe('FORBIDDEN');
    }
    expect((await guestDiff()).data.researchRevisionDiff).toBeNull();
    expect(await delivery.page(author, { language: 'uk', slug })).toBeNull();
    expect(await delivery.history(author, id, 0, 10)).toEqual([]);
    expect(
      await delivery.compare(author, id, revision.id, revision.id),
    ).toBeNull();
    for (const action of [
      'READ',
      'COMMENT',
      'BOOKMARK',
      'REACT',
      'SHARE',
    ] as const) {
      expect(await delivery.permits(id, target.id, author, action)).toBe(false);
    }
    expect(
      await fixture.prisma.researchRevision.count({ where: { pageId: id } }),
    ).toBe(1);
  });
  it('enforces page access for Wiki search and comment history when membership changes', async () => {
    const db = fixture.prisma;
    const suffix = randomUUID();
    const register = (label: string) =>
      app.get(AuthenticationPresentationService).register({
        email: label + suffix + '@dss.test',
        username: label + suffix,
        displayName: label,
        password: 'research-fixture-123',
      });
    const author = await register('author');
    const reader = await register('reader');
    const actorId = author.user.id;
    const key = 'wiki-' + suffix;
    const group = await db.accessGroup.create({
      data: {
        key,
        displayName: key,
        createdById: actorId,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: { create: { subjectId: actorId, grantedById: actorId } },
      },
    });
    const category = await db.researchCategory.create({
      data: { slug: key, name: key },
    });
    const service = app.get(ResearchLabService);
    const summary = 'Private summary ' + suffix;
    const draft = await service.createDraft({
      actorId,
      title: key,
      summary,
      proposedSlug: key,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    const published = await service.selfPublishDraft({
      ...draft,
      actorId,
      expectedVersion: draft.version,
      editSummary: 'First',
      correlationId: randomUUID(),
    });
    await db.researchPage.update({
      where: { id: draft.pageId },
      data: {
        visibility: 'GROUPS',
        primaryCategoryId: category.id,
        audienceGroups: { create: { groupKey: key } },
      },
    });
    const inactiveParent = await db.researchCategory.create({
      data: { slug: 'inactive-' + key, name: 'Inactive', isActive: false },
    });
    const hiddenChild = await db.researchCategory.create({
      data: {
        slug: 'hidden-' + key,
        name: 'Hidden',
        parentId: inactiveParent.id,
      },
    });
    await db.researchPageCategory.create({
      data: { pageId: draft.pageId, categoryId: hiddenChild.id },
    });
    const now = Date.now();
    const membership = await db.accessGroupMembership.create({
      data: {
        groupId: group.id,
        subjectId: reader.user.id,
        grantedById: actorId,
        validFrom: new Date(now - 86400000),
        validUntil: new Date(now + 86400000),
      },
    });
    const publicDraft = await service.createDraft({
      actorId,
      title: 'Public source',
      summary: '',
      proposedSlug: 'public-' + key,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    await service.selfPublishDraft({
      ...publicDraft,
      actorId,
      expectedVersion: publicDraft.version,
      editSummary: 'First',
      correlationId: randomUUID(),
    });
    await db.researchPage.update({
      where: { id: publicDraft.pageId },
      data: { allowIndexing: false },
    });
    await db.researchInternalLink.create({
      data: {
        sourcePageId: publicDraft.pageId,
        targetPageId: draft.pageId,
        anchorText: 'Linked group page',
      },
    });
    const manual = await db.researchManual.create({
      data: {
        slug: 'manual-' + key,
        title: 'Manual',
        chapters: {
          create: [
            { pageId: publicDraft.pageId, position: 0 },
            { pageId: draft.pageId, position: 1 },
          ],
        },
      },
    });
    const collection = await db.researchCollection.create({
      data: {
        slug: 'collection-' + key,
        title: 'Collection',
        items: {
          create: [
            { pageId: publicDraft.pageId, position: 0 },
            { pageId: draft.pageId, position: 1 },
          ],
        },
      },
    });
    const publicTag = await db.researchTag.create({
      data: {
        name: 'Public ' + key,
        slug: 'public-' + key,
        pages: { create: { pageId: publicDraft.pageId } },
      },
    });
    const privateTag = await db.researchTag.create({
      data: {
        name: 'Private ' + key,
        slug: 'private-' + key,
        pages: { create: { pageId: draft.pageId } },
      },
    });
    const publicTechnology = await db.researchTechnology.create({
      data: {
        name: 'Public ' + key,
        slug: 'public-' + key,
        pages: { create: { pageId: publicDraft.pageId } },
      },
    });
    const privateTechnology = await db.researchTechnology.create({
      data: {
        name: 'Private ' + key,
        slug: 'private-' + key,
        pages: { create: { pageId: draft.pageId } },
      },
    });
    const vocabularies = async (token?: string) => {
      const call = request(app.getHttpServer()).post('/api/graphql');
      if (token) call.set('Authorization', 'Bearer ' + token);
      const response = await call
        .send({
          query: 'query{researchTags{id} researchTechnologies{id}}',
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      const data = payload<{
        researchTags: { id: string }[];
        researchTechnologies: { id: string }[];
      }>(response).data;
      return {
        tags: data.researchTags
          .map((row) => row.id)
          .filter((id) => id === publicTag.id || id === privateTag.id),
        technologies: data.researchTechnologies
          .map((row) => row.id)
          .filter(
            (id) => id === publicTechnology.id || id === privateTechnology.id,
          ),
      };
    };
    const pageVocabulary = async (pageId: string, token?: string) => {
      const call = request(app.getHttpServer()).post('/api/graphql');
      if (token) call.set('Authorization', 'Bearer ' + token);
      const response = await call
        .send({
          query:
            'query($id:ID!){researchPage(id:$id){tags{id} technologies{id} primaryCategory{id} categories{id}}}',
          variables: { id: pageId },
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      return payload<{
        researchPage: {
          tags: { id: string }[];
          technologies: { id: string }[];
          primaryCategory: { id: string } | null;
          categories: { id: string }[];
        } | null;
      }>(response).data.researchPage;
    };
    const containers = async (token?: string) => {
      const call = request(app.getHttpServer()).post('/api/graphql');
      if (token) call.set('Authorization', 'Bearer ' + token);
      const response = await call
        .send({
          query:
            'query{researchManuals{id chapters{position page{id}}} researchCollections{id items{position page{id}}}}',
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      const data = payload<{
        researchManuals: { id: string; chapters: { page: { id: string } }[] }[];
        researchCollections: {
          id: string;
          items: { page: { id: string } }[];
        }[];
      }>(response).data;
      return {
        chapters: data.researchManuals
          .find((row) => row.id === manual.id)
          ?.chapters.map((row) => row.page.id),
        items: data.researchCollections
          .find((row) => row.id === collection.id)
          ?.items.map((row) => row.page.id),
      };
    };
    const publicOnly = {
      chapters: [publicDraft.pageId],
      items: [publicDraft.pageId],
    };
    const withGroup = {
      chapters: [publicDraft.pageId, draft.pageId],
      items: [publicDraft.pageId, draft.pageId],
    };
    expect(await containers()).toEqual(publicOnly);
    expect(await containers(reader.tokens.accessToken)).toEqual(withGroup);
    expect(await vocabularies()).toEqual({
      tags: [publicTag.id],
      technologies: [publicTechnology.id],
    });
    expect(await vocabularies(reader.tokens.accessToken)).toEqual({
      tags: [privateTag.id, publicTag.id],
      technologies: [privateTechnology.id, publicTechnology.id],
    });
    expect(await pageVocabulary(publicDraft.pageId)).toEqual({
      tags: [{ id: publicTag.id }],
      technologies: [{ id: publicTechnology.id }],
      primaryCategory: null,
      categories: [],
    });
    expect(await pageVocabulary(draft.pageId)).toBeNull();
    expect(
      await pageVocabulary(draft.pageId, reader.tokens.accessToken),
    ).toEqual({
      tags: [{ id: privateTag.id }],
      technologies: [{ id: privateTechnology.id }],
      primaryCategory: { id: category.id },
      categories: [],
    });
    const related = async (token?: string) => {
      const call = request(app.getHttpServer()).post('/api/graphql');
      if (token) call.set('Authorization', 'Bearer ' + token);
      const result = await call
        .send({
          query: 'query($id:ID!){researchRelatedPages(pageId:$id){id title}}',
          variables: { id: publicDraft.pageId },
        })
        .expect(200);
      expect(payload(result).errors).toBeUndefined();
      return payload<{ researchRelatedPages: { id: string; title: string }[] }>(
        result,
      ).data.researchRelatedPages;
    };
    expect(await related()).toEqual([]);
    expect(await related(reader.tokens.accessToken)).toEqual([
      { id: draft.pageId, title: key },
    ]);
    const search = async () => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + reader.tokens.accessToken)
        .send({
          query:
            'query($term:String!){search(source:RESEARCH_LAB,term:$term){items{id revisionId excerpt} total categories{slug total}}}',
          variables: { term: key },
        })
        .expect(200);
      const result = payload(response);
      expect(result.errors).toBeUndefined();
      return result.data.search;
    };
    const visible = {
      items: [
        {
          id: draft.pageId,
          revisionId: published.revisionId,
          excerpt: summary,
        },
      ],
      total: 1,
      categories: [{ slug: key, total: 1 }],
    };
    const empty = { items: [], total: 0, categories: [] };
    expect(await search()).toEqual(visible);
    const target = await db.researchPage.findUniqueOrThrow({
      where: { id: draft.pageId },
      select: { interactionTargetId: true },
    });
    const graphql = async <T>(
      query: string,
      variables: Record<string, unknown>,
    ) =>
      payload<T>(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', 'Bearer ' + reader.tokens.accessToken)
          .send({ query, variables })
          .expect(200),
      );
    const revisions = () =>
      graphql<{
        researchRevisionHistory: { id: string }[];
        researchRevisionDiff: { fromDocumentJson: string } | null;
      }>(
        'query($page:ID!,$revision:ID!){researchRevisionHistory(pageId:$page){id} researchRevisionDiff(pageId:$page,from:$revision,to:$revision){fromDocumentJson}}',
        { page: draft.pageId, revision: published.revisionId },
      );
    const visibleRevisions = await revisions();
    expect(visibleRevisions.errors).toBeUndefined();
    expect(visibleRevisions.data.researchRevisionHistory).toEqual([
      { id: published.revisionId },
    ]);
    expect(visibleRevisions.data.researchRevisionDiff).not.toBeNull();
    const saveBookmark = () =>
      graphql<{
        saveBookmark: { bookmark: { id: string; interactionTargetId: string } };
      }>(
        'mutation($id:ID!){saveBookmark(interactionTargetId:$id){bookmark{id interactionTargetId}}}',
        { id: target.interactionTargetId },
      );
    const saved = await saveBookmark();
    expect(saved.errors).toBeUndefined();
    expect(saved.data.saveBookmark.bookmark.interactionTargetId).toBe(
      target.interactionTargetId,
    );
    const add = (parentId?: string) =>
      graphql<{ createComment: { id: string } }>(
        'mutation($input:CreateCommentInput!){createComment(input:$input){id}}',
        { input: { ...target, parentId, body: 'Wiki discussion' } },
      );
    const parent = await add();
    expect(parent.errors).toBeUndefined();
    const commentId = parent.data.createComment.id;
    const history = () =>
      graphql<{ commentRevisions: { body: string }[] }>(
        'query($commentId:ID!){commentRevisions(commentId:$commentId){body}}',
        { commentId },
      );
    await db.researchPage.update({
      where: { id: draft.pageId },
      data: { allowComments: false },
    });
    expect((await add(commentId)).errors[0].extensions.code).toBe('FORBIDDEN');
    expect((await history()).data.commentRevisions).toEqual([
      { body: 'Wiki discussion' },
    ]);
    await db.researchPage.update({
      where: { id: draft.pageId },
      data: { allowComments: true },
    });
    expect((await add(commentId)).errors).toBeUndefined();
    const where = { id: membership.id };
    const authority = app.get<ResearchLabAuthorityAdapter>(
      ResearchLabAuthorityAdapter,
    );
    const atExpiry = jest
      .spyOn(authority, 'viewerFacts')
      .mockImplementationOnce((subjectId) =>
        authority.viewerFacts(subjectId, new Date(now + 86400000)),
      );
    try {
      expect(await search()).toEqual(empty);
    } finally {
      atExpiry.mockRestore();
    }
    expect(await search()).toEqual(visible);
    await db.accessGroupMembership.update({
      where,
      data: {
        revokedAt: new Date(),
        revokedById: actorId,
        revokeReason: 'Access withdrawn',
      },
    });
    expect(await search()).toEqual(empty);
    expect(await related(reader.tokens.accessToken)).toEqual([]);
    expect(await related()).toEqual([]);
    expect(await containers(reader.tokens.accessToken)).toEqual(publicOnly);
    expect(await vocabularies(reader.tokens.accessToken)).toEqual({
      tags: [publicTag.id],
      technologies: [publicTechnology.id],
    });
    expect(
      await pageVocabulary(draft.pageId, reader.tokens.accessToken),
    ).toBeNull();
    expect((await revisions()).data).toEqual({
      researchRevisionHistory: [],
      researchRevisionDiff: null,
    });
    expect((await history()).errors[0].extensions.code).toBe('FORBIDDEN');
    const list = (page: number) =>
      graphql(
        'query($id:ID!,$page:Int!){researchPage(id:$id){title} viewerBookmarks(pagination:{page:$page,limit:1}){items{id interactionTargetId} total totalPages}}',
        { id: draft.pageId, page },
      );
    expect(await list(1)).toEqual({
      data: {
        researchPage: null,
        viewerBookmarks: {
          items: [saved.data.saveBookmark.bookmark],
          total: 1,
          totalPages: 1,
        },
      },
    });
    expect(await list(2)).toEqual({
      data: {
        researchPage: null,
        viewerBookmarks: { items: [], total: 1, totalPages: 1 },
      },
    });
    expect((await saveBookmark()).errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await graphql(
        'mutation($id:ID!){removeBookmark(interactionTargetId:$id){saved changed}}',
        { id: target.interactionTargetId },
      ),
    ).toEqual({ data: { removeBookmark: { saved: false, changed: true } } });
    expect(await list(1)).toEqual({
      data: {
        researchPage: null,
        viewerBookmarks: { items: [], total: 0, totalPages: 0 },
      },
    });
    const removal = await graphql(
      'mutation($commentId:ID!){removeComment(commentId:$commentId){id}}',
      { commentId },
    );
    expect(removal.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await db.comment.findUniqueOrThrow({ where: { id: commentId } }),
    ).toMatchObject({
      deletedAt: null,
      deletedById: null,
      body: 'Wiki discussion',
    });
    await service.archive({
      actorId,
      pageId: draft.pageId,
      expectedPublicationGeneration: 1,
      correlationId: randomUUID(),
    });
    const report = async (
      token: string,
      subjectCommentId: string | null,
      targetId = target.interactionTargetId,
    ) =>
      payload(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', 'Bearer ' + token)
          .send({
            query:
              'mutation($input:ReportContentInput!){reportContent(input:$input){interactionTargetId commentId reporterId status}}',
            variables: {
              input: {
                interactionTargetId: targetId,
                commentId: subjectCommentId,
                category: 'OTHER',
                reason: 'Review archived content',
              },
            },
          })
          .expect(200),
      );
    for (const subject of [null, commentId]) {
      const denied = await report(reader.tokens.accessToken, subject);
      expect(denied.errors[0].extensions.code).toBe('FORBIDDEN');
    }
    expect(await db.contentReport.count({ where: target })).toBe(0);

    // The same reader can report as an ordinary member once the page admits members.
    await db.researchPage.update({
      where: { id: draft.pageId },
      data: { visibility: 'MEMBERS' },
    });
    for (const subject of [null, commentId]) {
      expect(await report(reader.tokens.accessToken, subject)).toEqual({
        data: {
          reportContent: {
            ...target,
            commentId: subject,
            reporterId: reader.user.id,
            status: 'OPEN',
          },
        },
      });
    }
    const beforeRemoval = await db.contentReport.findMany({
      where: target,
      orderBy: { id: 'asc' },
    });
    expect(beforeRemoval).toHaveLength(2);
    const removed = await graphql(
      'mutation($id:ID!){removeComment(commentId:$id){id}}',
      { id: commentId },
    );
    expect(removed.errors).toBeUndefined();
    const { reactionTargetId } = await db.comment.findUniqueOrThrow({
      where: { id: commentId },
      select: { reactionTargetId: true },
    });
    for (const result of [
      await report(author.tokens.accessToken, commentId),
      await report(author.tokens.accessToken, null, reactionTargetId),
    ]) {
      expect(result.errors[0].extensions.code).toBe('NOT_FOUND');
      expect(result.errors).toHaveLength(1);
    }
    expect(
      await db.contentReport.findMany({
        where: {
          interactionTargetId: {
            in: [target.interactionTargetId, reactionTargetId],
          },
        },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(beforeRemoval);
  }, 15000);

  it('keeps exact facets and stable ties across a search batch and on an empty deep page', async () => {
    const db = fixture.prisma;
    const author = randomUUID();
    const category = await db.researchCategory.create({
      data: { slug: 'cursor-' + author, name: 'Cursor' },
    });
    await db.user.create({
      data: {
        id: author,
        email: author + '@dss.test',
        username: author,
        passwordHash: 'fixture',
      },
    });
    const rows = Array.from({ length: 67 }, () => ({
      id: randomUUID(),
      target: randomUUID(),
      revision: randomUUID(),
    }));
    const term = 'Вибірка_%' + author;
    const wiki = createEmptyEditorDocument('WIKI');
    wiki.content.content = [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Visible public article' }],
      },
    ];
    const document = wiki as unknown as Prisma.InputJsonValue;
    await db.interactionTarget.createMany({
      data: rows.map((row) => ({
        id: row.target,
        kind: 'research-lab.page',
        ownerModule: 'research-lab',
        ownerType: 'ResearchPage',
        ownerId: row.id,
      })),
    });
    await db.researchPage.createMany({
      data: rows.map((row) => ({
        id: row.id,
        creatorId: author,
        slug: 'cursor-' + row.id,
        interactionTargetId: row.target,
        primaryCategoryId: category.id,
      })),
    });
    await db.researchRevision.createMany({
      data: rows.map((row) => ({
        id: row.revision,
        pageId: row.id,
        number: 1,
        authorId: author,
        title: term,
        summary: '',
        proposedSlug: 'cursor-' + row.id,
        document,
        plainText: '',
        searchText: '',
        editSummary: 'Initial',
        contentHash: 'a'.repeat(64),
        state: 'PUBLISHED' as const,
      })),
    });
    await db.$executeRaw`UPDATE research_pages p SET state='ACTIVE', visibility=CASE WHEN p.id=${rows[0].id} THEN 'MEMBERS'::"ResearchVisibility" ELSE 'PUBLIC'::"ResearchVisibility" END,
      "publishedRevisionId"=r.id, "publicationGeneration"=1,"firstPublishedAt"=CURRENT_TIMESTAMP,"lastPublishedAt"=CURRENT_TIMESTAMP
      FROM research_revisions r WHERE r."pageId"=p.id AND p."creatorId"=${author}`;
    const visible = rows
      .slice(1)
      .map((row) => row.id)
      .sort();
    const fixtureIds = new Set<string>(rows.map((row) => row.id));
    const ownRows = (entries: { id: string }[]) =>
      entries.filter((entry) => fixtureIds.has(entry.id));
    await db.researchInternalLink.createMany({
      data: [rows[0], rows[2]].map((row) => ({
        sourcePageId: rows[1].id,
        targetPageId: row.id,
        anchorText: 'Related',
      })),
    });
    const related = async (pageId: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query: 'query($id:ID!){researchRelatedPages(pageId:$id,limit:1){id}}',
          variables: { id: pageId },
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      return payload(response).data.researchRelatedPages;
    };
    expect(await related(rows[0].id)).toEqual([]);
    expect(await related(rows[1].id)).toEqual([{ id: rows[2].id }]);
    const source = rows[1].id;
    const linked = rows[2].id;
    const fallback = visible.find((id) => id !== source && id !== linked);
    expect(fallback).toBeDefined();
    for (const change of [
      { visibility: 'MEMBERS' as const },
      { visibility: 'PUBLIC' as const, state: 'ARCHIVED' as const },
      {
        state: 'TOMBSTONED' as const,
        tombstonedAt: new Date(),
        tombstonedById: author,
        tombstoneReason: 'Remove linked page',
      },
    ]) {
      await db.researchPage.update({ where: { id: linked }, data: change });
      expect(await related(source)).toEqual([{ id: fallback }]);
      expect(await related(linked)).toEqual([]);
    }
    await db.researchPage.update({
      where: { id: linked },
      data: {
        state: 'ACTIVE',
        tombstonedAt: null,
        tombstonedById: null,
        tombstoneReason: null,
      },
    });
    expect(await related(source)).toEqual([{ id: linked }]);
    const seoQuery =
      'query($public:ID!,$members:ID!){open:researchPageSeo(pageId:$public){id slug} closed:researchPageSeo(pageId:$members){id} researchSitemap(limit:100){id}}';
    const seo = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: seoQuery,
        variables: { public: rows[1].id, members: rows[0].id },
      })
      .expect(200);
    expect(payload(seo).errors).toBeUndefined();
    expect(payload(seo).data.open).toEqual({
      id: rows[1].id,
      slug: 'cursor-' + rows[1].id,
    });
    expect(payload(seo).data.closed).toBeNull();
    expect(
      ownRows(
        payload<{ researchSitemap: { id: string }[] }>(seo).data
          .researchSitemap,
      ),
    ).toEqual(visible.map((id) => ({ id })));
    await db.researchPage.update({
      where: { id: rows[1].id },
      data: { allowIndexing: false },
    });
    const catalog = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query{researchCatalog(limit:100){id} researchSitemap(limit:100){id}}',
      })
      .expect(200);
    expect(payload(catalog).errors).toBeUndefined();
    const catalogData = payload<{
      researchCatalog: { id: string }[];
      researchSitemap: { id: string }[];
    }>(catalog).data;
    expect(ownRows(catalogData.researchCatalog)).toEqual(
      visible.map((id) => ({ id })),
    );
    expect(ownRows(catalogData.researchSitemap)).toEqual(
      visible.filter((id) => id !== rows[1].id).map((id) => ({ id })),
    );
    const categories = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query($categoryId:ID!,$missingId:ID!){matching:researchCatalog(categoryId:$categoryId,limit:100){id} missing:researchCatalog(categoryId:$missingId,limit:100){id}}',
        variables: { categoryId: category.id, missingId: randomUUID() },
      })
      .expect(200);
    expect(payload(categories).errors).toBeUndefined();
    expect(payload(categories).data.matching).toEqual(
      visible.map((id) => ({ id })),
    );
    expect(payload(categories).data.missing).toEqual([]);
    const facetTag = await db.researchTag.create({
      data: { slug: 'cursor-' + author, name: 'Cursor' },
    });
    const facetTechnology = await db.researchTechnology.create({
      data: { slug: 'cursor-' + author, name: 'Cursor' },
    });
    await db.researchPageTag.createMany({
      data: [rows[0], rows[1]].map((row) => ({
        pageId: row.id,
        tagId: facetTag.id,
      })),
    });
    await db.researchPageTechnology.createMany({
      data: [rows[0], rows[1]].map((row) => ({
        pageId: row.id,
        technologyId: facetTechnology.id,
      })),
    });
    const facets = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query($tagId:ID!,$technologyId:ID!,$missingId:ID!){tagged:researchCatalog(tagId:$tagId,limit:100){id} technology:researchCatalog(technologyId:$technologyId,limit:100){id} combined:researchCatalog(tagId:$tagId,technologyId:$technologyId,limit:100){id} missing:researchCatalog(tagId:$missingId,limit:100){id}}',
        variables: {
          tagId: facetTag.id,
          technologyId: facetTechnology.id,
          missingId: randomUUID(),
        },
      })
      .expect(200);
    expect(payload(facets).errors).toBeUndefined();
    for (const key of ['tagged', 'technology', 'combined']) {
      expect(payload(facets).data[key]).toEqual([{ id: rows[1].id }]);
    }
    expect(payload(facets).data.missing).toEqual([]);
    const noindexSearch = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query($term:String!){search(source:RESEARCH_LAB,term:$term,page:1,pageSize:50){total}}',
        variables: { term },
      })
      .expect(200);
    expect(payload(noindexSearch).data.search).toMatchObject({ total: 66 });
    await db.researchPage.update({
      where: { id: rows[1].id },
      data: { allowIndexing: true },
    });
    const scans: { query: string; values: unknown[] }[] = [];
    fixture.prisma.$on('query', ({ query, params }) => {
      if (
        scans.length < 2 &&
        query.startsWith('SELECT') &&
        query.includes('"research_pages"') &&
        query.includes('ORDER BY') &&
        query.includes('LIMIT')
      ) {
        scans.push({ query, values: JSON.parse(params) as unknown[] });
      }
    });
    for (const page of [1, 2, 3]) {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query:
            'query($term:String!,$page:Int!){search(source:RESEARCH_LAB,term:$term,page:$page,pageSize:50){items{id} total categories{slug total}}}',
          variables: { term: term.toUpperCase(), page },
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      expect(payload(response).data.search).toEqual({
        items: visible.slice((page - 1) * 50, page * 50).map((id) => ({ id })),
        total: 66,
        categories: [{ slug: category.slug, total: 66 }],
      });
    }
    expect(scans).toHaveLength(2);
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=' + fixture.schema + ',public',
    });
    await client.connect();
    try {
      for (const [batch, scan] of scans.entries()) {
        const result = await client.query<{
          'QUERY PLAN': {
            Plan: { 'Actual Rows': number; 'Node Type': string };
            'Execution Time': number;
          }[];
        }>('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ' + scan.query, scan.values);
        const plan = result.rows[0]['QUERY PLAN'][0];
        if (batch === 0) expect(plan.Plan['Actual Rows']).toBe(64);
        else {
          // The plan row count can exceed the result batch size; the search
          // response above pins the exact pages and category totals.
          expect(plan.Plan['Actual Rows']).toBeGreaterThanOrEqual(2);
          expect(plan.Plan['Actual Rows']).toBeLessThanOrEqual(64);
        }
        expect(plan['Execution Time']).toBeGreaterThanOrEqual(0);
        if (process.env.DSS_RESEARCH_PLAN_OUTPUT === '1')
          console.info('Research Lab search plan', JSON.stringify(plan));
      }
    } finally {
      await client.end();
    }
    const browseScans: { query: string; values: unknown[] }[] = [];
    fixture.prisma.$on('query', ({ query, params }) => {
      if (
        query.startsWith('SELECT') &&
        query.includes('"research_pages"') &&
        query.includes('"allowIndexing"') &&
        query.includes('ORDER BY') &&
        query.includes('LIMIT')
      )
        browseScans.push({ query, values: JSON.parse(params) as unknown[] });
    });
    const browse = await app
      .get(ResearchLabDelivery)
      .publicIndex({ limit: 100 });
    const visibleIds = new Set<string>(visible);
    expect(browse.filter((entry) => visibleIds.has(entry.id))).toHaveLength(66);
    expect(browseScans.length).toBeGreaterThanOrEqual(2);
    const browseClient = new Client({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=' + fixture.schema + ',public',
    });
    await browseClient.connect();
    try {
      for (const scan of browseScans) {
        const result = await browseClient.query<{
          'QUERY PLAN': {
            Plan: {
              'Actual Rows': number;
              'Node Type': string;
              'Shared Read Blocks': number;
            };
            'Execution Time': number;
          }[];
        }>('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ' + scan.query, scan.values);
        const plan = result.rows[0]['QUERY PLAN'][0];
        expect(plan['Execution Time']).toBeGreaterThanOrEqual(0);
        if (process.env.DSS_RESEARCH_PLAN_OUTPUT === '1')
          console.info(
            'Research Lab browse plan',
            JSON.stringify({
              node: plan.Plan['Node Type'],
              rows: plan.Plan['Actual Rows'],
              executionMs: plan['Execution Time'],
              sharedReads: plan.Plan['Shared Read Blocks'],
            }),
          );
      }
    } finally {
      await browseClient.end();
    }
    const historyPage = rows.find((row) => row.id === visible[0])!;
    const historyRows = Array.from({ length: 64 }, (_, index) => ({
      id: randomUUID(),
      pageId: historyPage.id,
      number: index + 2,
      authorId: author,
      title: `Historical revision ${index + 2}`,
      summary: '',
      proposedSlug: 'cursor-' + historyPage.id,
      document,
      plainText: '',
      searchText: '',
      editSummary: 'Historical edit',
      contentHash: 'c'.repeat(64),
      state: 'SUPERSEDED' as const,
    }));
    await db.researchRevision.createMany({ data: historyRows });
    const revisionScans: {
      label: 'history' | 'diff';
      query: string;
      values: unknown[];
    }[] = [];
    let label: 'history' | 'diff' = 'history';
    fixture.prisma.$on('query', ({ query, params }) => {
      if (query.startsWith('SELECT') && query.includes('"research_revisions"'))
        revisionScans.push({
          label,
          query,
          values: JSON.parse(params) as unknown[],
        });
    });
    const delivery = app.get(ResearchLabDelivery);
    expect(await delivery.history(author, historyPage.id, 0, 50)).toHaveLength(
      50,
    );
    label = 'diff';
    expect(
      await delivery.compare(
        author,
        historyPage.id,
        historyPage.revision,
        historyRows[63].id,
      ),
    ).not.toBeNull();
    expect(revisionScans.some((scan) => scan.label === 'history')).toBe(true);
    expect(revisionScans.some((scan) => scan.label === 'diff')).toBe(true);
    const revisionClient = new Client({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=' + fixture.schema + ',public',
    });
    await revisionClient.connect();
    try {
      for (const scan of revisionScans) {
        const result = await revisionClient.query<{
          'QUERY PLAN': {
            Plan: {
              'Actual Rows': number;
              'Node Type': string;
              'Shared Read Blocks': number;
            };
            'Execution Time': number;
          }[];
        }>('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ' + scan.query, scan.values);
        const plan = result.rows[0]['QUERY PLAN'][0];
        expect(plan['Execution Time']).toBeGreaterThanOrEqual(0);
        if (process.env.DSS_RESEARCH_PLAN_OUTPUT === '1')
          console.info(
            `Research Lab ${scan.label} plan`,
            JSON.stringify({
              node: plan.Plan['Node Type'],
              rows: plan.Plan['Actual Rows'],
              executionMs: plan['Execution Time'],
              sharedReads: plan.Plan['Shared Read Blocks'],
            }),
          );
      }
    } finally {
      await revisionClient.end();
    }
    // Publish a replacement for the last row after the first batch was read.
    const last = rows.find((row) => row.id === visible.at(-1))!;
    const projector = app.get<EditorViewerDocumentProjector>(
      EDITOR_VIEWER_DOCUMENT_PROJECTOR,
    );
    const intercept = jest
      .spyOn(projector, 'project')
      .mockImplementationOnce(async (...args) => {
        await db.$transaction(async (tx) => {
          const revision = await tx.researchRevision.create({
            data: {
              pageId: last.id,
              number: 2,
              authorId: author,
              title: 'Replacement',
              summary: '',
              proposedSlug: 'cursor-' + last.id,
              document,
              plainText: '',
              searchText: '',
              editSummary: 'Replace title',
              contentHash: 'b'.repeat(64),
              state: 'PUBLISHED',
            },
          });
          await tx.researchPage.update({
            where: { id: last.id },
            data: {
              publishedRevisionId: revision.id,
              publicationGeneration: { increment: 1 },
              lastPublishedAt: new Date(),
            },
          });
        });
        return projector.project(...args);
      });
    const lastPage = async () => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query:
            'query($term:String!){search(source:RESEARCH_LAB,term:$term,page:2,pageSize:50){items{id} total categories{slug total}}}',
          variables: { term },
        })
        .expect(200);
      expect(payload(response).errors).toBeUndefined();
      return payload(response).data.search;
    };
    try {
      expect(await lastPage()).toEqual({
        items: visible.slice(50).map((id) => ({ id })),
        total: 66,
        categories: [{ slug: category.slug, total: 66 }],
      });
      expect(intercept).toHaveBeenCalled();
    } finally {
      intercept.mockRestore();
    }
    expect(await lastPage()).toEqual({
      items: visible.slice(50, -1).map((id) => ({ id })),
      total: 65,
      categories: [{ slug: category.slug, total: 65 }],
    });
  }, 120000);
  it('preserves draft reads and blocks Wiki edits until read-only is lifted', async () => {
    const suffix = randomUUID();
    const author = await app.get(AuthenticationPresentationService).register({
      email: suffix + '@dss.test',
      username: suffix,
      displayName: 'Wiki author',
      password: 'research-fixture-123',
    });
    const moderator = await fixture.prisma.user.create({
      data: {
        email: 'mod-' + suffix + '@dss.test',
        username: 'mod-' + suffix,
        passwordHash: 'fixture',
      },
    });
    const input = {
      title: 'Original title',
      summary: 'Draft',
      proposedSlug: 'readonly-' + suffix,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    };
    const { pageId, version } = await app
      .get(ResearchLabService)
      .createDraft({ actorId: author.user.id, ...input });
    const graphql = (query: string, variables: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + author.tokens.accessToken)
        .send({ query, variables })
        .expect(200);
    const save = () =>
      graphql(
        'mutation($input:ResearchSaveDraftInput!){saveResearchDraft(input:$input){pageId version}}',
        {
          input: {
            ...input,
            pageId,
            expectedVersion: version,
            title: 'Revised title',
          },
        },
      );
    const sanctions = app.get(ModerationSanctionsService);
    const { sanctionId } = await sanctions.issueReadOnly(
      { id: moderator.id, permissions: [Permission.ModerationReadOnlyIssue] },
      {
        subjectId: author.user.id,
        reason: 'Wiki fixture',
        context: null,
        expiresAt: new Date(Date.now() + 86400000),
      },
    );
    const denied = payload(await save());
    expect(denied.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(denied.errors[0].message).toContain('read-only');
    const read = payload(
      await graphql(
        'query($pageId:ID!){researchOwnDraft(pageId:$pageId){title version}}',
        { pageId },
      ),
    );
    expect(read.errors).toBeUndefined();
    expect(read.data.researchOwnDraft).toEqual({ title: input.title, version });
    await sanctions.revoke(
      { id: moderator.id, permissions: [Permission.ModerationSanctionsRevoke] },
      { sanctionId, reason: 'Lifted' },
    );
    const saved = payload(await save());
    expect(saved.errors).toBeUndefined();
    expect(saved.data.saveResearchDraft).toEqual({
      pageId,
      version: version + 1,
    });
  });

  it('resumes a private draft at the saved version and removes it from discovery after audience loss', async () => {
    const auth = app.get(AuthenticationPresentationService);
    const register = () => {
      const id = randomUUID();
      return auth.register({
        email: id + '@dss.test',
        username: id,
        displayName: 'Draft author',
        password: 'research-fixture-123',
      });
    };
    const author = await register();
    const other = await register();
    const service = app.get(ResearchLabService);
    const document = createEmptyEditorDocument('WIKI');
    const input = {
      title: 'Saved title',
      summary: 'Private summary',
      proposedSlug: 'resume-' + randomUUID(),
      documentJson: JSON.stringify(document),
    };
    const { pageId } = await service.createDraft({
      actorId: author.user.id,
      ...input,
    });
    await service.saveDraft({
      actorId: author.user.id,
      pageId,
      expectedVersion: 1,
      ...input,
    });
    const read = async (token: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + token)
        .send({
          query:
            'query($id:ID!){researchOwnDrafts(limit:1){pageId version} researchOwnDraft(pageId:$id){title version documentJson}}',
          variables: { id: pageId },
        })
        .expect(200);
      const result = payload<{
        researchOwnDrafts: { pageId: string; version: number }[];
        researchOwnDraft: {
          title: string;
          version: number;
          documentJson: string;
        } | null;
      }>(res);
      expect(result.errors).toBeUndefined();
      return result.data;
    };
    const saved = await read(author.tokens.accessToken);
    expect(saved.researchOwnDrafts).toEqual([{ pageId, version: 2 }]);
    expect(saved.researchOwnDraft).toMatchObject({
      title: input.title,
      version: 2,
    });
    expect(JSON.parse(saved.researchOwnDraft!.documentJson)).toEqual(document);
    const empty = { researchOwnDrafts: [], researchOwnDraft: null };
    expect(await read(other.tokens.accessToken)).toEqual(empty);
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: { visibility: 'GROUPS' },
    });
    expect(await read(author.tokens.accessToken)).toEqual(empty);
  });

  it('submits an authenticated Wiki draft with server-side decision evidence and requires Guardian for publication', async () => {
    const suffix = randomUUID();
    const member = await app.get(AuthenticationPresentationService).register({
      email: suffix + '@dss.test',
      username: 'research-' + suffix,
      displayName: 'Contributor',
      password: 'research-fixture-123',
    });
    const send = async (query: string, input: Record<string, unknown>) => {
      const response = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({ query, variables: { input } })
        .expect(200);
      return payload<{
        createResearchDraft: { pageId: string; version: number };
        submitResearchDraft: { revisionId: string; state: string };
      }>(response);
    };
    const created = await send(
      'mutation($input:ResearchDraftInput!){createResearchDraft(input:$input){pageId version}}',
      {
        title: 'GraphQL workflow',
        summary: 'Draft',
        proposedSlug: 'workflow-' + suffix,
        documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
      },
    );
    expect(created.errors).toBeUndefined();
    const { pageId, version } = created.data.createResearchDraft;
    const submitted = await send(
      'mutation($input:ResearchSubmitInput!){submitResearchDraft(input:$input){revisionId state}}',
      { pageId, expectedVersion: version, editSummary: 'First revision' },
    );
    expect(submitted.errors).toBeUndefined();
    const { revisionId, state } = submitted.data.submitResearchDraft;
    expect(state).toBe('IN_REVIEW');
    const decision =
      await fixture.prisma.researchReviewDecision.findFirstOrThrow({
        where: { revisionId },
      });
    expect(decision.actorId).toBe(member.user.id);
    expect(decision.policySnapshotHash).toMatch(/^[a-f0-9]{64}$/);
    expect(decision.auditCorrelationId).toMatch(/^[0-9a-f-]{36}$/);
    const denied = await send(
      'mutation($input:ResearchDecisionInput!){publishResearchRevision(input:$input){state}}',
      { pageId, revisionId },
    );
    expect(denied.errors[0].extensions.code).toBe('FORBIDDEN');
    const review = async () => {
      const result = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + member.tokens.accessToken)
        .send({
          query:
            'query($p:ID!,$r:ID!){researchReviewQueue(limit:1){id} researchPendingRevision(pageId:$p,revisionId:$r){documentJson}}',
          variables: { p: pageId, r: revisionId },
        })
        .expect(200);
      return payload<{
        researchReviewQueue: { id: string }[];
        researchPendingRevision: { documentJson: string } | null;
      }>(result);
    };
    expect((await review()).errors[0].extensions.code).toBe('FORBIDDEN');
    const diff = async (token: string) => {
      const result = await request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', 'Bearer ' + token)
        .send({
          query:
            'query($p:ID!,$r:ID!){researchRevisionDiff(pageId:$p,from:$r,to:$r){fromDocumentJson toDocumentJson}}',
          variables: { p: pageId, r: revisionId },
        })
        .expect(200);
      const comparison = payload<{
        researchRevisionDiff: {
          fromDocumentJson: string;
          toDocumentJson: string;
        } | null;
      }>(result);
      expect(comparison.errors).toBeUndefined();
      return comparison.data.researchRevisionDiff;
    };
    expect(await diff(member.tokens.accessToken)).toBeNull();
    const group = await fixture.prisma.accessGroup.create({
      data: {
        key: 'guardian-' + suffix,
        displayName: 'Wiki review',
        createdById: member.user.id,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: {
          create: { subjectId: member.user.id, grantedById: member.user.id },
        },
      },
    });
    const gate = await fixture.prisma.contentGate.create({
      data: {
        ownerId: member.user.id,
        operator: 'ALL',
        requirements: {
          create: { kind: 'GROUP', groupKey: 'group:separate-editors' },
        },
      },
    });
    const wiki = createEmptyEditorDocument('WIKI');
    const secret = 'gated-' + suffix;
    wiki.content.content = [
      {
        type: 'contentGate',
        attrs: { gateId: gate.id },
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: secret }] },
        ],
      },
    ];
    await fixture.prisma.researchRevision.update({
      where: { id: revisionId },
      data: { document: wiki as unknown as Prisma.InputJsonValue },
    });
    const viewer = await app.get(AuthenticationPresentationService).register({
      email: 'reviewer-' + suffix + '@dss.test',
      username: 'reviewer-' + suffix,
      displayName: 'Reviewer',
      password: 'research-fixture-123',
    });
    await fixture.prisma.accessGroupMembership.create({
      data: {
        subjectId: viewer.user.id,
        grantedById: member.user.id,
        groupId: group.id,
      },
    });
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', 'Bearer ' + viewer.tokens.accessToken)
      .send({
        query:
          'query($p:ID!,$r:ID!){researchPendingRevision(pageId:$p,revisionId:$r){documentJson}}',
        variables: { p: pageId, r: revisionId },
      })
      .expect(200);
    const projected = payload<{
      researchPendingRevision: { documentJson: string };
    }>(response);
    expect(await diff(viewer.tokens.accessToken)).toEqual({
      fromDocumentJson: projected.data.researchPendingRevision.documentJson,
      toDocumentJson: projected.data.researchPendingRevision.documentJson,
    });
    expect(projected.errors).toBeUndefined();
    expect(projected.data.researchPendingRevision.documentJson).not.toContain(
      secret,
    );
    await fixture.prisma.accessGroup.create({
      data: {
        key: 'separate-editors',
        displayName: 'Gate readers',
        createdById: member.user.id,
        memberships: {
          create: { subjectId: member.user.id, grantedById: member.user.id },
        },
      },
    });
    const allowed = await review();
    expect(allowed.errors).toBeUndefined();
    expect(allowed.data.researchReviewQueue).toEqual([{ id: revisionId }]);
    expect(allowed.data.researchPendingRevision?.documentJson).toContain(
      secret,
    );
    await fixture.prisma.researchPage.update({
      where: { id: pageId },
      data: { visibility: 'GROUPS' },
    });
    expect(await diff(viewer.tokens.accessToken)).toBeNull();
    expect((await review()).data).toEqual({
      researchReviewQueue: [],
      researchPendingRevision: null,
    });
    await fixture.prisma.accessGroup.update({
      where: { id: group.id },
      data: { enabled: false },
    });
    expect((await review()).errors[0].extensions.code).toBe('FORBIDDEN');

    expect(
      await fixture.prisma.researchPage.findUniqueOrThrow({
        where: { id: pageId },
      }),
    ).toMatchObject({ publishedRevisionId: null, publicationGeneration: 0 });
  });
  it('manages six subscription targets without granting page access', async () => {
    const suffix = randomUUID();
    const member = await app.get(AuthenticationPresentationService).register({
      email: `research-subscription-${suffix}@dss.test`,
      username: `research-subscription-${suffix}`,
      displayName: 'Subscriber',
      password: 'research-fixture-123',
    });
    await fixture.prisma.accessGroup.create({
      data: {
        key: `guardian-subscription-${suffix}`,
        displayName: 'Research Guardian',
        createdById: member.user.id,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: {
          create: { subjectId: member.user.id, grantedById: member.user.id },
        },
      },
    });
    const service = app.get(ResearchLabService);
    const draft = await service.createDraft({
      actorId: member.user.id,
      title: 'Subscription page',
      summary: '',
      proposedSlug: `subscription-${suffix}`,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    await service.selfPublishDraft({
      ...draft,
      actorId: member.user.id,
      expectedVersion: draft.version,
      editSummary: 'Published',
      correlationId: randomUUID(),
    });
    const category = await fixture.prisma.researchCategory.create({
      data: { name: 'Subscriptions', slug: `subscriptions-${suffix}` },
    });
    const manual = await fixture.prisma.researchManual.create({
      data: {
        title: 'Subscriptions',
        slug: `subscriptions-${suffix}`,
        chapters: { create: { pageId: draft.pageId, position: 0 } },
      },
    });
    const collection = await fixture.prisma.researchCollection.create({
      data: {
        title: 'Subscriptions',
        slug: `subscriptions-${suffix}`,
        items: { create: { pageId: draft.pageId, position: 0 } },
      },
    });
    const technology = await fixture.prisma.researchTechnology.create({
      data: {
        name: 'Subscriptions',
        slug: `subscriptions-${suffix}`,
        pages: { create: { pageId: draft.pageId } },
      },
    });
    const targets = [
      ['PAGE', draft.pageId],
      ['CATEGORY', category.id],
      ['MANUAL', manual.id],
      ['COLLECTION', collection.id],
      ['TECHNOLOGY', technology.id],
      ['AUTHOR', member.user.id],
    ] as const;
    const send = async (query: string, variables: Record<string, unknown>) =>
      payload(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', `Bearer ${member.tokens.accessToken}`)
          .send({ query, variables })
          .expect(200),
      );
    const subscribe =
      'mutation($type:ResearchSubscriptionTargetType!,$id:ID!){subscribeResearchTarget(targetType:$type,targetId:$id)}';
    for (const [type, id] of targets) {
      const result = await send(subscribe, { type, id });
      expect(result.errors).toBeUndefined();
      expect(result.data.subscribeResearchTarget).toBe(true);
    }
    expect(
      (await send(subscribe, { type: 'PAGE', id: draft.pageId })).errors,
    ).toBeUndefined();
    expect(
      await fixture.prisma.researchSubscription.count({
        where: { subscriberId: member.user.id },
      }),
    ).toBe(6);
    const listed = await send(
      'query{researchSubscriptions{targetType targetId}}',
      {},
    );
    expect(listed.errors).toBeUndefined();
    expect(listed.data.researchSubscriptions).toEqual(
      expect.arrayContaining(
        targets.map(([targetType, targetId]) => ({ targetType, targetId })),
      ),
    );
    const fact = await fixture.prisma.researchPublicationFact.findFirstOrThrow({
      where: { pageId: draft.pageId, action: 'QUALIFY' },
      orderBy: { sequence: 'desc' },
    });
    const notification =
      await fixture.prisma.researchSubscriptionNotification.create({
        data: {
          recipientId: member.user.id,
          pageId: draft.pageId,
          factId: fact.id,
          occurredAt: fact.occurredAt,
        },
      });
    const inboxQuery =
      'query{myResearchSubscriptionNotifications{items{id pageId readAt} total unread} myUnreadResearchSubscriptionCount}';
    const inbox = await send(inboxQuery, {});
    expect(inbox.errors).toBeUndefined();
    expect(inbox.data).toEqual({
      myResearchSubscriptionNotifications: {
        items: [{ id: notification.id, pageId: draft.pageId, readAt: null }],
        total: 1,
        unread: 1,
      },
      myUnreadResearchSubscriptionCount: 1,
    });
    const marked = await send(
      'mutation($id:ID!){markResearchSubscriptionNotificationRead(id:$id)}',
      { id: notification.id },
    );
    expect(marked.data.markResearchSubscriptionNotificationRead).toBe(0);
    await fixture.prisma.researchPage.update({
      where: { id: draft.pageId },
      data: { visibility: 'GROUPS' },
    });
    expect((await send(inboxQuery, {})).data).toEqual({
      myResearchSubscriptionNotifications: { items: [], total: 0, unread: 0 },
      myUnreadResearchSubscriptionCount: 0,
    });
    expect(
      (await send(subscribe, { type: 'PAGE', id: draft.pageId })).errors[0]
        .extensions.code,
    ).toBe('NOT_FOUND');
    expect(
      (await send(subscribe, { type: 'MANUAL', id: manual.id })).errors[0]
        .extensions.code,
    ).toBe('NOT_FOUND');
    const current = await send(
      'query($id:ID!){researchTargetSubscribed(targetType:PAGE,targetId:$id)}',
      { id: draft.pageId },
    );
    expect(current.data.researchTargetSubscribed).toBe(true);
    const hiddenPage = await send('query($id:ID!){researchPage(id:$id){id}}', {
      id: draft.pageId,
    });
    expect(hiddenPage.errors).toBeUndefined();
    expect(hiddenPage.data.researchPage).toBeNull();
    const removed = await send(
      'mutation($id:ID!){unsubscribeResearchTarget(targetType:PAGE,targetId:$id)}',
      { id: draft.pageId },
    );
    expect(removed.data.unsubscribeResearchTarget).toBe(false);
    expect(
      (
        await send(
          'query($id:ID!){researchTargetSubscribed(targetType:PAGE,targetId:$id)}',
          { id: draft.pageId },
        )
      ).data.researchTargetSubscribed,
    ).toBe(false);
    await fixture.prisma.researchCategory.update({
      where: { id: category.id },
      data: { isActive: false },
    });
  });

  it('shows review decisions only to their currently authorized author', async () => {
    const suffix = randomUUID();
    const identity = app.get(AuthenticationPresentationService);
    const author = await identity.register({
      email: `review-author-${suffix}@dss.test`,
      username: `review-author-${suffix}`,
      displayName: 'Review author',
      password: 'research-fixture-123',
    });
    const guardian = await identity.register({
      email: `review-guardian-${suffix}@dss.test`,
      username: `review-guardian-${suffix}`,
      displayName: 'Review Guardian',
      password: 'research-fixture-123',
    });
    await fixture.prisma.accessGroup.create({
      data: {
        key: `review-guardian-${suffix}`,
        displayName: 'Research review Guardian',
        createdById: guardian.user.id,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: {
          create: {
            subjectId: guardian.user.id,
            grantedById: guardian.user.id,
          },
        },
      },
    });
    const research = app.get(ResearchLabService);
    const draft = await research.createDraft({
      actorId: author.user.id,
      title: 'Private review inbox',
      summary: '',
      proposedSlug: `review-inbox-${suffix}`,
      documentJson: JSON.stringify(createEmptyEditorDocument('WIKI')),
    });
    const submitted = await research.submitDraft({
      actorId: author.user.id,
      pageId: draft.pageId,
      expectedVersion: draft.version,
      editSummary: 'Ready for review',
      correlationId: randomUUID(),
    });
    await research.publishRevision({
      actorId: guardian.user.id,
      pageId: draft.pageId,
      revisionId: submitted.revisionId,
      correlationId: randomUUID(),
    });
    const event = await fixture.prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: draft.pageId,
        eventName: 'research-lab.revision.published.v1',
      },
    });
    expect(event.payload).toMatchObject({
      revisionId: submitted.revisionId,
      authorId: author.user.id,
    });
    const notification = await fixture.prisma.researchReviewNotification.create(
      {
        data: {
          recipientId: author.user.id,
          pageId: draft.pageId,
          revisionId: submitted.revisionId,
          decisionEventId: event.id,
          actorId: guardian.user.id,
          kind: 'PUBLISHED',
          occurredAt: event.occurredAt,
        },
      },
    );
    const query =
      'query{myResearchReviewNotifications{items{id pageId revisionId kind readAt} total unread} myUnreadResearchReviewCount}';
    const send = async (token: string, operation: string) =>
      payload(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', `Bearer ${token}`)
          .send({ query: operation })
          .expect(200),
      );
    const authorFeed = await send(author.tokens.accessToken, query);
    expect(authorFeed.errors).toBeUndefined();
    expect(authorFeed.data).toEqual({
      myResearchReviewNotifications: {
        items: [
          {
            id: notification.id,
            pageId: draft.pageId,
            revisionId: submitted.revisionId,
            kind: 'PUBLISHED',
            readAt: null,
          },
        ],
        total: 1,
        unread: 1,
      },
      myUnreadResearchReviewCount: 1,
    });
    expect((await send(guardian.tokens.accessToken, query)).data).toMatchObject(
      {
        myResearchReviewNotifications: { items: [], total: 0, unread: 0 },
        myUnreadResearchReviewCount: 0,
      },
    );
    const marked = await send(
      author.tokens.accessToken,
      `mutation{markResearchReviewNotificationRead(id:"${notification.id}")}`,
    );
    expect(marked.data.markResearchReviewNotificationRead).toBe(0);
    await fixture.prisma.researchPage.update({
      where: { id: draft.pageId },
      data: { visibility: 'GROUPS' },
    });
    expect((await send(author.tokens.accessToken, query)).data).toMatchObject({
      myResearchReviewNotifications: { items: [], total: 0, unread: 0 },
      myUnreadResearchReviewCount: 0,
    });
  });

  it('shows published Wiki mentions only while the publication is visible', async () => {
    const suffix = randomUUID();
    const identity = app.get(AuthenticationPresentationService);
    const guardian = await identity.register({
      email: `mention-guardian-${suffix}@dss.test`,
      username: `mention-guardian-${suffix}`,
      displayName: 'Mention Guardian',
      password: 'research-fixture-123',
    });
    const recipient = await identity.register({
      email: `mention-recipient-${suffix}@dss.test`,
      username: `mr${suffix.replaceAll('-', '').slice(0, 28)}`,
      displayName: 'Mention recipient',
      password: 'research-fixture-123',
    });
    await fixture.prisma.accessGroup.create({
      data: {
        key: `mention-guardian-${suffix}`,
        displayName: 'Research mention Guardian',
        createdById: guardian.user.id,
        capabilities: { create: { key: 'KNOWLEDGE_FORGE_GUARDIAN' } },
        memberships: {
          create: {
            subjectId: guardian.user.id,
            grantedById: guardian.user.id,
          },
        },
      },
    });
    const document = createEmptyEditorDocument('WIKI');
    document.content.content = [
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              userId: recipient.user.id,
              username: recipient.user.username,
            },
          },
        ],
      },
    ];
    const research = app.get(ResearchLabService);
    const draft = await research.createDraft({
      actorId: guardian.user.id,
      title: 'Visible mention',
      summary: '',
      proposedSlug: `mention-${suffix}`,
      documentJson: JSON.stringify(document),
    });
    const published = await research.selfPublishDraft({
      actorId: guardian.user.id,
      pageId: draft.pageId,
      expectedVersion: draft.version,
      editSummary: 'Publish mention',
      correlationId: randomUUID(),
    });
    const fact = await fixture.prisma.outboxEvent.findFirstOrThrow({
      where: {
        aggregateId: draft.pageId,
        eventName: 'research-lab.publication.qualify.v1',
      },
    });
    expect(fact.payload).toMatchObject({
      mentionedUserIds: [recipient.user.id],
      sourceRevisionId: published.revisionId,
    });
    const notification =
      await fixture.prisma.researchMentionNotification.create({
        data: {
          recipientId: recipient.user.id,
          pageId: draft.pageId,
          factId: fact.id,
          sourceRevisionId: published.revisionId,
          actorId: guardian.user.id,
          occurredAt: fact.occurredAt,
        },
      });
    const query =
      'query{myResearchMentionNotifications{items{id pageId sourceRevisionId readAt} total unread} myUnreadResearchMentionCount}';
    const send = async (token: string, operation: string) =>
      payload(
        await request(app.getHttpServer())
          .post('/api/graphql')
          .set('Authorization', `Bearer ${token}`)
          .send({ query: operation })
          .expect(200),
      );
    expect((await send(recipient.tokens.accessToken, query)).data).toEqual({
      myResearchMentionNotifications: {
        items: [
          {
            id: notification.id,
            pageId: draft.pageId,
            sourceRevisionId: published.revisionId,
            readAt: null,
          },
        ],
        total: 1,
        unread: 1,
      },
      myUnreadResearchMentionCount: 1,
    });
    expect((await send(guardian.tokens.accessToken, query)).data).toMatchObject(
      {
        myResearchMentionNotifications: { items: [], total: 0, unread: 0 },
      },
    );
    expect(
      (
        await send(
          recipient.tokens.accessToken,
          `mutation{markResearchMentionNotificationRead(id:"${notification.id}")}`,
        )
      ).data.markResearchMentionNotificationRead,
    ).toBe(0);
    await fixture.prisma.researchPage.update({
      where: { id: draft.pageId },
      data: { visibility: 'GROUPS' },
    });
    expect(
      (await send(recipient.tokens.accessToken, query)).data,
    ).toMatchObject({
      myResearchMentionNotifications: { items: [], total: 0, unread: 0 },
      myUnreadResearchMentionCount: 0,
    });
  });
});
