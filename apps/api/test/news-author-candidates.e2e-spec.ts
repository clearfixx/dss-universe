/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Regression Tests
 * 📄 File: apps/api/test/news-author-candidates.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Live-database regression for the News author picker: authorization, minimal
 * projection, search by username and display name, literal wildcards, inactive
 * members, bounded pagination and input limits. Also confirms that changing an
 * author still requires the administrative role.
 *
 * ⚠️ Important:
 * Synthetic users only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createEmptyEditorDocument } from '@dss/editor';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '@api/core/database';
import { AppModule } from '../src/app.module';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';
import { NewsService } from '../src/modules/news/application/services/news.service';
import { EDITOR_CODE_HIGHLIGHTER } from '../src/modules/editor/application/contracts/editor-code-highlighter.interface';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

type Register = Awaited<
  ReturnType<AuthenticationPresentationService['register']>
>;

describe('News author candidates (e2e)', () => {
  let app: INestApplication<App>;
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let prisma: PrismaService;
  let editor: Register;
  let plain: Register;
  let anaUser: Register;
  let percentUser: Register;
  let inactive: Register;
  let article: { id: string };

  async function register(displayName: string, username?: string) {
    const id = randomUUID().slice(0, 8);
    return app.get(AuthenticationPresentationService).register({
      email: 'cand-' + id + '@dss.test',
      username: username ?? 'cand' + id,
      displayName,
      password: 'synthetic-candidate-password-123',
    });
  }
  async function graphql(
    query: string,
    variables: Record<string, unknown>,
    token?: string,
  ) {
    const call = request(app.getHttpServer()).post('/api/graphql');
    if (token) call.set('Authorization', 'Bearer ' + token);
    const response = await call.send({ query, variables }).expect(200);
    return response.body as {
      errors?: { message: string; extensions?: { code?: string } }[];
      data?: Record<string, unknown> | null;
    };
  }
  const candidates = `query($term:String,$page:Int,$pageSize:Int){newsAuthorCandidates(term:$term,page:$page,pageSize:$pageSize){total page pageSize totalPages items{id username displayName}}}`;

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

    editor = await register('Synthetic Editor');
    plain = await register('Synthetic Reader');
    anaUser = await register(
      'Synthetic Anna',
      'anaqueue' + randomUUID().slice(0, 6),
    );
    percentUser = await register('Synthetic 100% pure');
    inactive = await register('Synthetic Anastasia');
    await prisma.user.update({
      where: { id: inactive.user.id },
      data: { status: 'DEACTIVATED' },
    });

    const publish = await prisma.permission.upsert({
      where: { key: 'news.publish' },
      update: {},
      create: { key: 'news.publish', label: 'Synthetic publish' },
    });
    await prisma.userPermission.create({
      data: { userId: editor.user.id, permissionId: publish.id },
    });
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  });

  it('refuses a guest', async () => {
    const body = await graphql(candidates, { term: 'ana' });
    expect(body.errors?.length ?? 0).toBeGreaterThan(0);
    expect(body.data?.newsAuthorCandidates ?? null).toBeNull();
  });

  it('refuses a signed-in member without news.publish', async () => {
    const body = await graphql(
      candidates,
      { term: 'ana' },
      plain.tokens.accessToken,
    );
    expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(body.data?.newsAuthorCandidates ?? null).toBeNull();
  });

  it('finds active members by username and by display name, with the minimal projection only', async () => {
    const body = await graphql(
      candidates,
      { term: 'anna' },
      editor.tokens.accessToken,
    );
    expect(body.errors).toBeUndefined();
    const page = body.data!.newsAuthorCandidates as {
      items: Record<string, unknown>[];
      total: number;
    };
    expect(page.items.map(({ id }) => id)).toContain(anaUser.user.id);
    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual([
        'displayName',
        'id',
        'username',
      ]);
    }
  });

  it('excludes a deactivated member from search but still names them as a current author', async () => {
    const found = await graphql(
      candidates,
      { term: 'Anastasia' },
      editor.tokens.accessToken,
    );
    expect(
      (
        found.data!.newsAuthorCandidates as { items: { id: string }[] }
      ).items.map(({ id }) => id),
    ).not.toContain(inactive.user.id);
    const named = await graphql(
      'query($ids:[ID!]!){newsAuthorsByIds(ids:$ids){id username}}',
      { ids: [inactive.user.id] },
      editor.tokens.accessToken,
    );
    expect(named.errors).toBeUndefined();
    expect(named.data!.newsAuthorsByIds).toEqual([
      expect.objectContaining({ id: inactive.user.id }),
    ]);
  });

  it('matches a percent sign literally, not as a wildcard', async () => {
    const literal = await graphql(
      candidates,
      { term: '%' },
      editor.tokens.accessToken,
    );
    const names = (
      literal.data!.newsAuthorCandidates as { items: { id: string }[] }
    ).items.map(({ id }) => id);
    expect(names).toEqual([percentUser.user.id]);
  });

  it('pages within bounds and returns an empty page past the end', async () => {
    const first = await graphql(
      candidates,
      { term: '', page: 1, pageSize: 2 },
      editor.tokens.accessToken,
    );
    const page = first.data!.newsAuthorCandidates as {
      items: unknown[];
      total: number;
      totalPages: number;
      page: number;
      pageSize: number;
    };
    expect(page.items).toHaveLength(2);
    expect(page.pageSize).toBe(2);
    expect(page.totalPages).toBe(Math.ceil(page.total / 2));
    const past = await graphql(
      candidates,
      { term: '', page: 999, pageSize: 2 },
      editor.tokens.accessToken,
    );
    expect(
      (past.data!.newsAuthorCandidates as { items: unknown[] }).items,
    ).toEqual([]);
  });

  it('rejects oversized input before any read', async () => {
    const term = await graphql(
      candidates,
      { term: 'x'.repeat(65), page: 1, pageSize: 10 },
      editor.tokens.accessToken,
    );
    expect(term.errors?.[0]?.message).toBe('Author search term is too long.');
    const size = await graphql(
      candidates,
      { term: '', page: 1, pageSize: 26 },
      editor.tokens.accessToken,
    );
    expect(size.errors?.[0]?.message).toBe(
      'Author search page size is invalid.',
    );
    const ids = Array.from({ length: 51 }, () => randomUUID());
    const many = await graphql(
      'query($ids:[ID!]!){newsAuthorsByIds(ids:$ids){id}}',
      { ids },
      editor.tokens.accessToken,
    );
    expect(many.errors?.[0]?.message).toBe('Too many authors requested.');
  });

  it('keeps the author change behind the administrative role even for a news.publish holder', async () => {
    const created = await app.get(NewsService).createDraft({
      authorId: editor.user.id,
      language: 'uk',
      postType: 'STANDARD',
      visibility: 'PUBLIC',
      slug: 'cand-' + randomUUID(),
      title: 'Synthetic candidate',
      shortText: 'Synthetic candidate summary',
      documentJson: JSON.stringify(createEmptyEditorDocument('NEWS')),
      coverMediaId: null,
    });
    article = { id: created.id };
    const body = await graphql(
      'mutation($a:ID!,$u:ID!){setNewsArticleAuthor(articleId:$a,authorId:$u){id}}',
      { a: article.id, u: anaUser.user.id },
      editor.tokens.accessToken,
    );
    expect(body.errors?.length ?? 0).toBeGreaterThan(0);
    const row = await prisma.newsArticle.findUniqueOrThrow({
      where: { id: article.id },
    });
    expect(row.authorId).toBe(editor.user.id);
  });
});
