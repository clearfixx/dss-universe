/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Regression Tests
 * 📄 File: apps/api/test/news-category-visibility.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Migrated, live-database regression for News category visibility (P2A-REV-01..04):
 * global search items, totals and facets, article reads, direct interactions,
 * the category picker and assignment rules, for each viewer class.
 *
 * ⚠️ Important:
 * Synthetic data only. Administrative roles see hidden categories; a delegated
 * news.taxonomy.manage permission manages categories but does not read hidden ones.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { INestApplication } from '@nestjs/common';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createEmptyEditorDocument, type EditorNode } from '@dss/editor';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '@api/core/database';
import { AppModule } from '../src/app.module';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';
import { NewsService } from '../src/modules/news/application/services/news.service';
import { AccessGroupsService } from '../src/modules/iam/access-groups/application/access-groups.service';
import { EDITOR_CODE_HIGHLIGHTER } from '../src/modules/editor/application/contracts/editor-code-highlighter.interface';
import {
  NEWS_INTERACTION_DECISIONS,
  type NewsInteractionDecisions,
} from '../src/modules/news';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';
import {
  elevateAdministrativeSession,
  grantAdministrativeAccess,
  type AdministrativeSession,
} from './helpers/admin-session.fixture';

type Register = Awaited<
  ReturnType<AuthenticationPresentationService['register']>
>;

describe('News category visibility regressions (e2e)', () => {
  let app: INestApplication<App>;
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let prisma: PrismaService;
  let owner: Register;
  let plain: Register;
  let member: Register;
  let admin: Register;
  let delegate: Register;
  let staffGroupKey: string;
  let cats: Record<
    'open' | 'off' | 'staff' | 'textOnly',
    { id: string; slug: string }
  >;
  let term: string;
  let arts: Record<
    'open' | 'staff' | 'off' | 'multi',
    { id: string; slug: string; interactionTargetId: string }
  >;
  const paragraph = (text: string): EditorNode => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  });

  async function register(): Promise<Register> {
    const id = randomUUID();
    return app.get(AuthenticationPresentationService).register({
      email: 'vis-' + id + '@dss.test',
      username: 'vis-' + id,
      displayName: 'Synthetic Visibility Pilot',
      password: 'synthetic-visibility-password-123',
    });
  }

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    prisma = fixture.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(EDITOR_CODE_HIGHLIGHTER)
      .useValue({ highlight: () => Promise.resolve('') })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    owner = await register();
    plain = await register();
    member = await register();
    admin = await register();
    delegate = await register();

    const manage = await prisma.permission.upsert({
      where: { key: 'permissions.manage' },
      update: {},
      create: {
        key: 'permissions.manage',
        label: 'Synthetic group management',
      },
    });
    await prisma.userPermission.create({
      data: { userId: owner.user.id, permissionId: manage.id },
    });
    const taxonomy = await prisma.permission.upsert({
      where: { key: 'news.taxonomy.manage' },
      update: {},
      create: {
        key: 'news.taxonomy.manage',
        label: 'Synthetic taxonomy management',
      },
    });
    await prisma.userPermission.create({
      data: { userId: delegate.user.id, permissionId: taxonomy.id },
    });
    const role = await prisma.role.upsert({
      where: { name: 'admin' },
      update: {},
      create: { name: 'admin', label: 'Synthetic admin' },
    });
    await prisma.userRole.create({
      data: { userId: admin.user.id, roleId: role.id },
    });

    staffGroupKey = 'vis-' + randomUUID().slice(0, 8);
    const group = await app.get(AccessGroupsService).create(owner.user.id, {
      key: staffGroupKey,
      displayName: 'Synthetic staff audience',
      capabilities: [],
    });
    await app.get(AccessGroupsService).grant(owner.user.id, {
      groupId: group.id,
      subjectId: member.user.id,
      validFrom: new Date(Date.now() - 60000),
      validUntil: null,
    });
  }, 120000);

  beforeEach(async () => {
    term = 'visterm' + randomUUID().replace(/-/g, '');
    const suffix = randomUUID().slice(0, 8);
    const open = await prisma.newsCategory.create({
      data: { slug: 'open-' + suffix, name: 'Open' },
    });
    const off = await prisma.newsCategory.create({
      data: { slug: 'off-' + suffix, name: 'Off', isActive: false },
    });
    const staff = await prisma.newsCategory.create({
      data: {
        slug: 'staff-' + suffix,
        name: 'Staff',
        accessMode: 'RESTRICTED',
        audience: { create: [{ subjectKey: 'group:' + staffGroupKey }] },
      },
    });
    const textOnly = await prisma.newsCategory.create({
      data: {
        slug: 'text-' + suffix,
        name: 'Text only',
        allowedPostTypes: ['TEXT'],
      },
    });
    cats = {
      open: { id: open.id, slug: open.slug },
      off: { id: off.id, slug: off.slug },
      staff: { id: staff.id, slug: staff.slug },
      textOnly: { id: textOnly.id, slug: textOnly.slug },
    };
    arts = {
      open: await publish([cats.open.id], 'open'),
      staff: await publish([cats.staff.id], 'staff'),
      off: await publish([cats.off.id], 'off'),
      multi: await publish([cats.open.id, cats.staff.id], 'multi'),
    };
  });

  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  });

  async function publish(categoryIds: string[], label: string) {
    const document = createEmptyEditorDocument('NEWS');
    document.content.content = [paragraph(term + ' ' + label)];
    const draft = await app.get(NewsService).createDraft({
      authorId: owner.user.id,
      language: 'uk',
      postType: 'STANDARD',
      visibility: 'PUBLIC',
      slug: 'vis-' + randomUUID(),
      title: 'Synthetic ' + label,
      shortText: 'Synthetic visibility summary',
      documentJson: JSON.stringify(document),
      coverMediaId: null,
    });
    const article = await prisma.newsArticle.update({
      where: { id: draft.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        categories: {
          create: categoryIds.map((categoryId, index) => ({
            categoryId,
            isPrimary: index === 0,
          })),
        },
      },
    });
    return {
      id: article.id,
      slug: article.slug,
      interactionTargetId: article.interactionTargetId,
    };
  }

  type Viewer = { label: string; token?: string; id?: string };
  const viewers = (): Record<string, Viewer> => ({
    guest: { label: 'guest' },
    plain: {
      label: 'plain',
      token: plain.tokens.accessToken,
      id: plain.user.id,
    },
    member: {
      label: 'member',
      token: member.tokens.accessToken,
      id: member.user.id,
    },
    admin: {
      label: 'admin',
      token: admin.tokens.accessToken,
      id: admin.user.id,
    },
    delegate: {
      label: 'delegate',
      token: delegate.tokens.accessToken,
      id: delegate.user.id,
    },
  });

  async function graphql(
    query: string,
    variables: Record<string, unknown>,
    token?: string | AdministrativeSession,
  ) {
    const call = request(app.getHttpServer()).post('/api/graphql');
    if (typeof token === 'string') call.set('Authorization', 'Bearer ' + token);
    else if (token) call.set(token.headers());
    const response = await call.send({ query, variables }).expect(200);
    return response.body as {
      errors?: { message: string }[];
      data?: Record<string, unknown> | null;
    };
  }

  async function sharedSearch(token?: string) {
    const body = await graphql(
      'query Shared($term:String!){search(term:$term){total items{id} categories{slug total}}}',
      { term },
      token,
    );
    expect(body.errors).toBeUndefined();
    return body.data!.search as {
      total: number;
      items: { id: string }[];
      categories: { slug: string; total: number }[];
    };
  }

  const visibleIds = (page: { items: { id: string }[] }) =>
    page.items.map(({ id }) => id).sort();

  type Key = 'open' | 'staff' | 'off' | 'multi';
  // Expected visible articles and facet totals per viewer, from the approved model:
  // guests/plain/delegate see open only; audience members add staff; administrators see all.
  const expectations: Record<string, Key[]> = {
    guest: ['open'],
    plain: ['open'],
    delegate: ['open'],
    member: ['open', 'staff', 'multi'],
    admin: ['open', 'staff', 'off', 'multi'],
  };
  const facetOf = (keys: Key[]) => {
    const count = (slug: 'open' | 'staff' | 'off') =>
      keys.filter(
        (key) =>
          key === slug ||
          (key === 'multi' && (slug === 'open' || slug === 'staff')),
      ).length;
    return { open: count('open'), staff: count('staff'), off: count('off') };
  };

  it.each(Object.keys(expectations))(
    'global search for %s returns only the articles and facets that viewer may see',
    async (who) => {
      const keys = expectations[who];
      const page = await sharedSearch(viewers()[who].token);
      expect(visibleIds(page)).toEqual(keys.map((key) => arts[key].id).sort());
      expect(page.total).toBe(keys.length);
      const expected = facetOf(keys);
      const facet = (slug: string) =>
        page.categories.find((category) => category.slug === slug)?.total ?? 0;
      expect(facet(cats.open.slug)).toBe(expected.open);
      expect(facet(cats.staff.slug)).toBe(expected.staff);
      // Facets join active categories only (existing behavior on main): a switched-off
      // category never gets a facet, even for administrators who see its articles.
      expect(facet(cats.off.slug)).toBe(0);
    },
  );

  it('does not let a multi-category article leak through its open category for guests', async () => {
    const page = await sharedSearch();
    expect(visibleIds(page)).not.toContain(arts.multi.id);
    expect(visibleIds(page)).not.toContain(arts.staff.id);
    expect(visibleIds(page)).not.toContain(arts.off.id);
  });

  it.each([
    [
      'guest',
      undefined,
      { open: true, staff: false, off: false, multi: false },
    ],
    ['plain', 'plain', { open: true, staff: false, off: false, multi: false }],
    [
      'delegate',
      'delegate',
      { open: true, staff: false, off: false, multi: false },
    ],
    ['member', 'member', { open: true, staff: true, off: false, multi: true }],
    ['admin', 'admin', { open: true, staff: true, off: true, multi: true }],
  ] as const)(
    'article reads for %s follow the same category rule',
    async (_who, key, expected) => {
      const token = key ? viewers()[key].token : undefined;
      for (const name of ['open', 'staff', 'off', 'multi'] as const) {
        const body = await graphql(
          'query($slug:String!){fullNews(language:"uk",slug:$slug){id}}',
          { slug: arts[name].slug },
          token,
        );
        expect(body.errors).toBeUndefined();
        const found = body.data?.fullNews as { id: string } | null | undefined;
        expect(Boolean(found)).toBe(expected[name]);
      }
    },
  );

  it.each([
    ['guest', undefined, false],
    ['plain', 'plain', false],
    ['delegate', 'delegate', false],
    ['member', 'member', true],
    ['admin', 'admin', true],
  ] as const)(
    'direct share on a hidden-category article for %s is %s by the server policy',
    async (_who, key, allowed) => {
      const token = key ? viewers()[key].token : undefined;
      const body = await graphql(
        'mutation($targetId:ID!,$visitorId:String!){result:recordInteractionShare(input:{interactionTargetId:$targetId,visitorId:$visitorId,channel:COPY_LINK}){changed shareCount}}',
        { targetId: arts.staff.interactionTargetId, visitorId: randomUUID() },
        token,
      );
      if (allowed) {
        expect(body.errors).toBeUndefined();
        expect(body.data?.result).toMatchObject({ changed: true });
      } else {
        expect(body.errors?.length ?? 0).toBeGreaterThan(0);
        expect(body.data?.result ?? null).toBeNull();
      }
    },
  );

  it('keeps a visible-category view working for guests while a hidden-category view is refused', async () => {
    const visible = await graphql(
      'mutation($targetId:ID!,$visitorId:String!){result:recordInteractionView(input:{interactionTargetId:$targetId,visitorId:$visitorId}){changed}}',
      { targetId: arts.open.interactionTargetId, visitorId: randomUUID() },
    );
    expect(visible.errors).toBeUndefined();
    expect(visible.data?.result).toEqual({ changed: true });
    const hidden = await graphql(
      'mutation($targetId:ID!,$visitorId:String!){result:recordInteractionView(input:{interactionTargetId:$targetId,visitorId:$visitorId}){changed}}',
      { targetId: arts.multi.interactionTargetId, visitorId: randomUUID() },
    );
    expect(hidden.errors?.length ?? 0).toBeGreaterThan(0);
  });

  it.each([
    ['COMMENT', 'staff'],
    ['REACT', 'staff'],
    ['BOOKMARK', 'staff'],
    ['READ', 'staff'],
  ] as const)(
    'server policy refuses %s on a hidden-category article for guests and plain users',
    async (capability, article) => {
      const decisions = app.get<NewsInteractionDecisions>(
        NEWS_INTERACTION_DECISIONS,
      );
      const target = arts[article];
      expect(
        await decisions.authorize({
          articleId: target.id,
          interactionTargetId: target.interactionTargetId,
          viewer: 'GUEST',
          capability,
        }),
      ).toEqual({ allowed: false, reason: 'NEWS_CATEGORY_UNAVAILABLE' });
      expect(
        await decisions.authorize({
          articleId: target.id,
          interactionTargetId: target.interactionTargetId,
          viewer: 'AUTHENTICATED',
          viewerId: plain.user.id,
          capability,
        }),
      ).toEqual({ allowed: false, reason: 'NEWS_CATEGORY_UNAVAILABLE' });
      expect(
        await decisions.authorize({
          articleId: target.id,
          interactionTargetId: target.interactionTargetId,
          viewer: 'AUTHENTICATED',
          viewerId: member.user.id,
          capability,
        }),
      ).toEqual({ allowed: true });
    },
  );

  it('lists only the categories the actor may assign', async () => {
    const names = async (token: string) => {
      const body = await graphql('query{newsCategories{slug}}', {}, token);
      expect(body.errors).toBeUndefined();
      return (body.data!.newsCategories as { slug: string }[]).map(
        ({ slug }) => slug,
      );
    };
    const plainList = await names(plain.tokens.accessToken);
    expect(plainList).toContain(cats.open.slug);
    expect(plainList).not.toContain(cats.staff.slug);
    expect(plainList).not.toContain(cats.off.slug);
    expect(await names(delegate.tokens.accessToken)).not.toContain(
      cats.staff.slug,
    );
    expect(await names(member.tokens.accessToken)).toContain(cats.staff.slug);
    expect(await names(admin.tokens.accessToken)).toContain(cats.staff.slug);
  });

  it('refuses assignment of a hidden category to a non-member editor', async () => {
    await expect(
      app.get(NewsService).createDraft({
        authorId: plain.user.id,
        actorId: plain.user.id,
        language: 'uk',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        slug: 'vis-' + randomUUID(),
        title: 'Synthetic assignment',
        shortText: 'Synthetic assignment summary',
        documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
        coverMediaId: null,
        categoryId: cats.staff.id,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      app.get(NewsService).createDraft({
        authorId: delegate.user.id,
        actorId: delegate.user.id,
        language: 'uk',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        slug: 'vis-' + randomUUID(),
        title: 'Synthetic delegated',
        shortText: 'Synthetic delegated summary',
        documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
        coverMediaId: null,
        categoryId: cats.staff.id,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a switched-off category and a post type the category does not accept', async () => {
    const base = {
      authorId: owner.user.id,
      actorId: owner.user.id,
      language: 'uk',
      visibility: 'PUBLIC' as const,
      title: 'Synthetic assignment',
      shortText: 'Synthetic assignment summary',
      documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
      coverMediaId: null,
    };
    await expect(
      app.get(NewsService).createDraft({
        ...base,
        postType: 'STANDARD',
        slug: 'vis-' + randomUUID(),
        categoryId: cats.off.id,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      app.get(NewsService).createDraft({
        ...base,
        postType: 'STANDARD',
        slug: 'vis-' + randomUUID(),
        categoryId: cats.textOnly.id,
      }),
    ).rejects.toThrow('News category does not accept this post type.');
  });

  it('allows an audience member to assign a restricted category that accepts the type', async () => {
    const created = await app.get(NewsService).createDraft({
      authorId: member.user.id,
      actorId: member.user.id,
      language: 'uk',
      postType: 'STANDARD',
      visibility: 'PUBLIC',
      slug: 'vis-' + randomUUID(),
      title: 'Synthetic member assignment',
      shortText: 'Synthetic member assignment summary',
      documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
      coverMediaId: null,
      categoryId: cats.staff.id,
    });
    expect(created.id).toBeDefined();
  });

  describe('effective category access along the hierarchy', () => {
    async function child(
      parentId: string,
      extra: Record<string, unknown> = {},
    ) {
      return prisma.newsCategory.create({
        data: {
          slug: 'child-' + randomUUID().slice(0, 8),
          name: 'Synthetic child',
          parentId,
          ...extra,
        },
      });
    }
    async function visibleInSearch(articleId: string, token?: string) {
      const page = await sharedSearch(token);
      return page.items.some(({ id }) => id === articleId);
    }
    async function readable(slug: string, token?: string) {
      const body = await graphql(
        'query($slug:String!){fullNews(language:"uk",slug:$slug){id}}',
        { slug },
        token,
      );
      expect(body.errors).toBeUndefined();
      return Boolean(body.data?.fullNews);
    }
    const memberToken = () => member.tokens.accessToken;
    const plainToken = () => plain.tokens.accessToken;
    const adminToken = () => admin.tokens.accessToken;
    const delegateToken = () => delegate.tokens.accessToken;

    it('public parent + restricted child: the child is restricted, the parent stays public', async () => {
      const c = await child(cats.open.id, {
        accessMode: 'RESTRICTED',
        audience: { create: [{ subjectKey: 'group:' + staffGroupKey }] },
      });
      const art = await publish([c.id], 'public-parent-restricted-child');
      expect(await visibleInSearch(arts.open.id)).toBe(true);
      expect(await visibleInSearch(art.id)).toBe(false);
      expect(await visibleInSearch(art.id, memberToken())).toBe(true);
      expect(await visibleInSearch(art.id, plainToken())).toBe(false);
      expect(await readable(art.slug)).toBe(false);
      expect(await readable(art.slug, memberToken())).toBe(true);
    });

    it('restricted parent + public child: the child inherits the parent restriction', async () => {
      const c = await child(cats.staff.id);
      const art = await publish([c.id], 'restricted-parent-public-child');
      expect(await visibleInSearch(art.id)).toBe(false);
      expect(await visibleInSearch(art.id, plainToken())).toBe(false);
      expect(await visibleInSearch(art.id, memberToken())).toBe(true);
      expect(await visibleInSearch(art.id, adminToken())).toBe(true);
      expect(await readable(art.slug)).toBe(false);
      const meta = await graphql(
        'query($slug:String!){newsCategoryMeta(slug:$slug){slug}}',
        { slug: c.slug },
      );
      expect(meta.errors).toBeUndefined();
      expect(meta.data?.newsCategoryMeta).toBeNull();
    });

    it('restricted parent + restricted child with different groups requires both (AND)', async () => {
      const groups = app.get(AccessGroupsService);
      const other = await groups.create(owner.user.id, {
        key: 'vis-' + randomUUID().slice(0, 8),
        displayName: 'Synthetic second audience',
        capabilities: [],
      });
      const c = await child(cats.staff.id, {
        accessMode: 'RESTRICTED',
        audience: { create: [{ subjectKey: 'group:' + other.key }] },
      });
      const art = await publish([c.id], 'and-two-groups');
      expect(await visibleInSearch(art.id, memberToken())).toBe(false);
      expect(await visibleInSearch(art.id, plainToken())).toBe(false);
      await groups.grant(owner.user.id, {
        groupId: other.id,
        subjectId: member.user.id,
        validFrom: new Date(Date.now() - 60000),
        validUntil: null,
      });
      expect(await visibleInSearch(art.id, memberToken())).toBe(true);
    });

    it('inactive parent hides an active child; reactivation restores it without touching the child', async () => {
      const c = await child(cats.off.id);
      const art = await publish([c.id], 'inactive-parent-active-child');
      expect(await visibleInSearch(art.id)).toBe(false);
      expect(await visibleInSearch(art.id, plainToken())).toBe(false);
      expect(await visibleInSearch(art.id, delegateToken())).toBe(false);
      expect(await visibleInSearch(art.id, memberToken())).toBe(false);
      expect(await visibleInSearch(art.id, adminToken())).toBe(true);
      const before = await prisma.newsCategory.findUniqueOrThrow({
        where: { id: c.id },
      });
      expect(before.isActive).toBe(true);

      await prisma.newsCategory.update({
        where: { id: cats.off.id },
        data: { isActive: true },
      });
      expect(await visibleInSearch(art.id)).toBe(true);
      expect(await readable(art.slug, plainToken())).toBe(true);
      const after = await prisma.newsCategory.findUniqueOrThrow({
        where: { id: c.id },
      });
      expect(after).toMatchObject({ parentId: cats.off.id, isActive: true });
    });

    it('a delegated news.taxonomy.manage permission gives no bypass over a hidden child', async () => {
      const c = await child(cats.staff.id);
      const art = await publish([c.id], 'delegate-no-bypass');
      expect(await visibleInSearch(art.id, delegateToken())).toBe(false);
      expect(await readable(art.slug, delegateToken())).toBe(false);
    });

    it('hides a child of a hidden parent from the category picker and refuses its assignment', async () => {
      const c = await child(cats.staff.id);
      const names = async (token: string) => {
        const body = await graphql('query{newsCategories{slug}}', {}, token);
        expect(body.errors).toBeUndefined();
        return (body.data!.newsCategories as { slug: string }[]).map(
          ({ slug }) => slug,
        );
      };
      expect(await names(plainToken())).not.toContain(c.slug);
      expect(await names(memberToken())).toContain(c.slug);
      const base = {
        language: 'uk',
        postType: 'STANDARD' as const,
        visibility: 'PUBLIC' as const,
        title: 'Synthetic child assignment',
        shortText: 'Synthetic child assignment summary',
        documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
        coverMediaId: null,
        categoryId: c.id,
      };
      await expect(
        app.get(NewsService).createDraft({
          ...base,
          authorId: plain.user.id,
          actorId: plain.user.id,
          slug: 'vis-' + randomUUID(),
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      const created = await app.get(NewsService).createDraft({
        ...base,
        authorId: member.user.id,
        actorId: member.user.id,
        slug: 'vis-' + randomUUID(),
      });
      expect(created.id).toBeDefined();
    });

    it('applies the same effective rule to interactions on a child of a hidden parent', async () => {
      const c = await child(cats.staff.id);
      const art = await publish([c.id], 'interaction-child');
      const decisions = app.get<NewsInteractionDecisions>(
        NEWS_INTERACTION_DECISIONS,
      );
      expect(
        await decisions.authorize({
          articleId: art.id,
          interactionTargetId: art.interactionTargetId,
          viewer: 'GUEST',
          capability: 'COMMENT',
        }),
      ).toEqual({ allowed: false, reason: 'NEWS_CATEGORY_UNAVAILABLE' });
      expect(
        await decisions.authorize({
          articleId: art.id,
          interactionTargetId: art.interactionTargetId,
          viewer: 'AUTHENTICATED',
          viewerId: member.user.id,
          capability: 'COMMENT',
        }),
      ).toEqual({ allowed: true });
    });

    it('does not expose a related article in a hidden category', async () => {
      const hidden = await publish(
        [(await child(cats.staff.id)).id],
        'related-hidden-target',
      );
      const visibleSource = await publish([cats.open.id], 'related-source');
      await prisma.newsInternalLink.create({
        data: {
          sourceArticleId: visibleSource.id,
          targetArticleId: hidden.id,
          type: 'RELATED',
          anchorText: 'Synthetic related',
          createdById: owner.user.id,
        },
      });
      const related = async (token?: string) => {
        const body = await graphql(
          'query($slug:String!){fullNews(language:"uk",slug:$slug){related{title}}}',
          { slug: visibleSource.slug },
          token,
        );
        expect(body.errors).toBeUndefined();
        return (
          (body.data?.fullNews as { related: { title: string }[] } | null)
            ?.related ?? []
        ).map(({ title }) => title);
      };
      expect(await related()).not.toContain('Synthetic related-hidden-target');
      expect(await related(memberToken())).toContain(
        'Synthetic related-hidden-target',
      );
    });

    it('chronological navigation skips a hidden neighbor and discloses nothing for a hidden current article', async () => {
      const c = await child(cats.staff.id);
      const base = Date.now() + 3_600_000;
      const first = await publish([cats.open.id], 'nav-first');
      const hidden = await publish([c.id], 'nav-hidden');
      const last = await publish([cats.open.id], 'nav-last');
      await prisma.newsArticle.update({
        where: { id: first.id },
        data: {
          publishedAt: new Date(base + 1000),
          displayPublishedAt: new Date(base + 1000),
        },
      });
      await prisma.newsArticle.update({
        where: { id: hidden.id },
        data: {
          publishedAt: new Date(base + 2000),
          displayPublishedAt: new Date(base + 2000),
        },
      });
      await prisma.newsArticle.update({
        where: { id: last.id },
        data: {
          publishedAt: new Date(base + 3000),
          displayPublishedAt: new Date(base + 3000),
        },
      });
      const navigate = async (articleId: string, token?: string) => {
        const body = await graphql(
          'query($articleId:ID!){newsNavigation(articleId:$articleId){previous{id} next{id}}}',
          { articleId },
          token,
        );
        expect(body.errors).toBeUndefined();
        return body.data!.newsNavigation as {
          previous: { id: string } | null;
          next: { id: string } | null;
        };
      };
      const guestNext = await navigate(first.id);
      expect(guestNext.next?.id).toBe(last.id);
      expect(guestNext.next?.id).not.toBe(hidden.id);
      expect((await navigate(first.id, memberToken())).next?.id).toBe(
        hidden.id,
      );
      // A hidden current article answers as unavailable: no neighbor is disclosed.
      expect(await navigate(hidden.id)).toEqual({ previous: null, next: null });
    });

    it('lets a non-admin editor with the taxonomy permission read neither the hidden article nor its neighbors', async () => {
      const c = await child(cats.staff.id);
      const art = await publish([c.id], 'delegate-navigation');
      const body = await graphql(
        'query($articleId:ID!){newsNavigation(articleId:$articleId){previous{id} next{id}}}',
        { articleId: art.id },
        delegateToken(),
      );
      expect(body.errors).toBeUndefined();
      expect(body.data?.newsNavigation).toEqual({ previous: null, next: null });
    });
  });

  describe('author change', () => {
    const adminToken = () => admin.tokens.accessToken;
    it('refuses the change without the administrative role and writes no audit record', async () => {
      const target = arts.open;
      const body = await graphql(
        'mutation($articleId:ID!,$authorId:ID!){result:setNewsArticleAuthor(articleId:$articleId,authorId:$authorId){id}}',
        { articleId: target.id, authorId: member.user.id },
        plain.tokens.accessToken,
      );
      expect(body.errors?.length ?? 0).toBeGreaterThan(0);
      expect(body.data?.result ?? null).toBeNull();
      expect(
        await prisma.newsArticle.findUniqueOrThrow({
          where: { id: target.id },
        }),
      ).toMatchObject({ authorId: owner.user.id });
      expect(
        await prisma.auditRecord.count({
          where: { action: 'news.article.author-changed', targetId: target.id },
        }),
      ).toBe(0);
    });

    it('changes the author as an administrator and records the change in the audit log', async () => {
      // Administrative role and the publishing permission are both required (fail closed).
      const publish = await prisma.permission.upsert({
        where: { key: 'news.publish' },
        update: {},
        create: { key: 'news.publish', label: 'Synthetic publish' },
      });
      await prisma.userPermission.create({
        data: { userId: admin.user.id, permissionId: publish.id },
      });
      // Author changes are admin-only: eligible administrator, elevated through
      // the real mutation and CSRF token.
      await grantAdministrativeAccess(prisma, admin.user.id, { eligible: true });
      const session = await elevateAdministrativeSession(
        app,
        admin.tokens.accessToken,
        'synthetic-visibility-password-123',
      );
      const target = arts.open;
      const body = await graphql(
        'mutation($articleId:ID!,$authorId:ID!){result:setNewsArticleAuthor(articleId:$articleId,authorId:$authorId){id}}',
        { articleId: target.id, authorId: member.user.id },
        session,
      );
      expect(body.errors).toBeUndefined();
      expect(
        await prisma.newsArticle.findUniqueOrThrow({
          where: { id: target.id },
        }),
      ).toMatchObject({ authorId: member.user.id });
      const record = await prisma.auditRecord.findFirst({
        where: { action: 'news.article.author-changed', targetId: target.id },
      });
      expect(record).toMatchObject({
        actorId: admin.user.id,
        metadata: { previousAuthorId: owner.user.id, authorId: member.user.id },
      });
    });
  });
});
