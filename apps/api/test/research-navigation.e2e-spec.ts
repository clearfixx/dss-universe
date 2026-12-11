import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';
import { OutboxWriterService } from '@api/core/events';
import { AppModule } from '../src/app.module';
import { ResearchNavigationService } from '../src/modules/research-lab/infrastructure/research-navigation.service';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Research navigation (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let app: INestApplication<App>;
  let navigation: ResearchNavigationService;
  const organizer = randomUUID();

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    await fixture.prisma.user.create({
      data: {
        id: organizer,
        email: `navigation-${organizer}@dss.test`,
        username: `navigation-${organizer}`,
        passwordHash: 'fixture-hash',
      },
    });
    navigation = new ResearchNavigationService(
      fixture.prisma,
      {
        canOrganize: (id: string) => Promise.resolve(id === organizer),
        canModerate: () => Promise.resolve(false),
        viewerFacts: () =>
          Promise.resolve({
            authenticated: false,
            groups: [],
            premium: false,
            guardian: false,
          }),
      },
      new AuditWriterService(new AuditRedactionService()),
      new OutboxWriterService(),
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fixture.prisma)
      .compile();
    app = module.createNestApplication();
    await app.init();
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  });

  it('requires organizer, rejects cycles and removes hidden child targets from GraphQL', async () => {
    const category = await fixture.prisma.researchCategory.create({
      data: {
        name: 'Navigation',
        slug: `navigation-${randomUUID()}`,
      },
    });
    await expect(
      navigation.create(randomUUID(), {
        language: 'uk',
        position: 0,
        target: { categoryId: category.id },
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    const root = await navigation.create(organizer, {
      language: 'uk',
      position: 0,
      target: { categoryId: category.id },
    });
    const pageId = randomUUID();
    const interactionTarget = await fixture.prisma.interactionTarget.create({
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
        creatorId: organizer,
        interactionTargetId: interactionTarget.id,
        language: 'uk',
        slug: `hidden-${pageId}`,
        state: 'DRAFT',
      },
    });
    const child = await navigation.create(organizer, {
      language: 'uk',
      parentId: root.id,
      position: 1,
      target: { pageId },
    });
    const hiddenDescendant = await navigation.create(organizer, {
      language: 'uk',
      parentId: child.id,
      position: 0,
      target: { categoryId: category.id },
    });
    const visibleCategory = await fixture.prisma.researchCategory.create({
      data: { name: 'Visible child', slug: `visible-${randomUUID()}` },
    });
    const visibleChild = await navigation.create(organizer, {
      language: 'uk',
      parentId: root.id,
      position: 2,
      target: { categoryId: visibleCategory.id },
    });
    const visibleGrandchild = await navigation.create(organizer, {
      language: 'uk',
      parentId: visibleChild.id,
      position: 0,
      target: { categoryId: category.id },
    });
    await expect(
      navigation.create(organizer, {
        language: 'uk',
        position: 2,
        target: { categoryId: category.id, pageId },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(
      navigation.move(organizer, {
        id: root.id,
        expectedParentId: null,
        expectedPosition: 0,
        parentId: child.id,
        position: 2,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(
      navigation.remove(organizer, {
        id: root.id,
        expectedParentId: null,
        expectedPosition: 9,
      }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(
      navigation.remove(organizer, {
        id: root.id,
        expectedParentId: null,
        expectedPosition: 0,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });

    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query { researchNavigation(language: "uk") { id targetKind targetId children { id } } }',
      });
    const body = response.body as unknown as {
      errors?: unknown;
      data: {
        researchNavigation: Array<{
          id: string;
          targetKind: string;
          targetId: string;
          children: Array<{ id: string }>;
        }>;
      };
    };
    expect(body.errors).toBeUndefined();
    const nodes = body.data.researchNavigation;
    const rootNode = nodes.find((node) => node.id === root.id);
    expect(rootNode?.targetKind).toBe('CATEGORY');
    expect(rootNode?.targetId).toBe(category.id);
    expect(rootNode?.children).toEqual([{ id: visibleChild.id }]);
    expect(JSON.stringify(nodes)).not.toContain(child.id);
    expect(JSON.stringify(nodes)).not.toContain(hiddenDescendant.id);

    const flatResponse = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'query { researchNavigationEntries(language: "uk") { id parentId position targetKind targetId slug title } }',
      });
    const flatBody = flatResponse.body as unknown as {
      errors?: unknown;
      data: {
        researchNavigationEntries: Array<{
          id: string;
          parentId: string | null;
        }>;
      };
    };
    expect(flatBody.errors).toBeUndefined();
    expect(
      flatBody.data.researchNavigationEntries.map(({ id, parentId }) => ({
        id,
        parentId,
      })),
    ).toEqual(
      expect.arrayContaining([
        { id: root.id, parentId: null },
        { id: visibleChild.id, parentId: root.id },
        {
          id: visibleGrandchild.id,
          parentId: visibleChild.id,
        },
      ]),
    );
    expect(
      JSON.stringify(flatBody.data.researchNavigationEntries),
    ).not.toContain(child.id);
    expect(
      JSON.stringify(flatBody.data.researchNavigationEntries),
    ).not.toContain(hiddenDescendant.id);
  });
});
