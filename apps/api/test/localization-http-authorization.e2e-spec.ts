/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/test/localization-http-authorization.e2e-spec.ts
 *
 * 🎯 Purpose:
 * HTTP-level authorization of the localization administration API and the
 * public catalog, through the real GraphQL endpoint and the production
 * administrative boundary (no test override).
 *
 * ⚠️ Important:
 * • Guest, member without permissions, and an owner holding every localization
 *   permission must all be denied administration in production.
 * • The public active-locales query stays available without authentication.
 * • No signing or guard bypass; tokens come from the real login path.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '@api/core/database';
import { AppModule } from '../src/app.module';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';

const LOCALIZATION_PERMISSIONS = [
  'localization.languages.manage',
  'localization.keys.manage',
  'localization.translations.manage',
  'localization.history.read',
];

describe('Localization HTTP authorization (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const subjects: string[] = [];

  beforeAll(async () => {
    // Production wiring: the administrative boundary is NOT overridden.
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (!app) return;
    // Only the grants and audit rows this suite created; the users carry unique
    // addresses and stay in the disposable test database.
    await prisma.userPermission.deleteMany({
      where: { userId: { in: subjects } },
    });
    await prisma.auditRecord.deleteMany({
      where: { actorId: { in: subjects } },
    });
    await app.close();
  });

  async function register(label: string) {
    const suffix = randomUUID();
    const email = `loc-http-${label}-${suffix}@dss.test`;
    const password = 'loc-http-fixture-password-123';
    const identity = await app.get(AuthenticationPresentationService).register({
      email,
      password,
      username: `loc-http-${label}-${suffix}`,
      displayName: `Loc ${label}`,
    });
    subjects.push(identity.user.id);
    return { user: identity.user, email, password };
  }

  async function tokenFor(email: string, password: string) {
    return (
      await app
        .get(AuthenticationPresentationService)
        .login({ email, password })
    ).tokens.accessToken;
  }

  type GraphQLBody = {
    data?: Record<string, unknown> | null;
    errors?: Array<{ message: string; extensions?: { code?: string } }>;
  };

  async function graphql(
    query: string,
    token?: string,
  ): Promise<{ status: number; body: GraphQLBody }> {
    const req = request(app.getHttpServer() as App)
      .post('/api/graphql')
      .send({ query });
    const res = await (token
      ? req.set('Authorization', `Bearer ${token}`)
      : req);
    return { status: res.status, body: res.body as GraphQLBody };
  }

  const ADMIN_LANGUAGES = '{ adminLocalizationLanguages { code } }';

  it('serves the public active locales without authentication', async () => {
    const response = await graphql('{ localizationActiveLocales { code } }');
    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data?.localizationActiveLocales).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'uk' })]),
    );
  });

  it('denies the administrative query to a guest', async () => {
    const response = await graphql(ADMIN_LANGUAGES);
    expect(response.body.data?.adminLocalizationLanguages ?? null).toBeNull();
    expect(response.body.errors?.length).toBeGreaterThan(0);
  });

  it('denies the administrative query to a member without permissions', async () => {
    const member = await register('member');
    const token = await tokenFor(member.email, member.password);
    const response = await graphql(ADMIN_LANGUAGES, token);
    expect(response.body.data?.adminLocalizationLanguages ?? null).toBeNull();
    expect(response.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  });

  it('denies an owner with every localization permission in production', async () => {
    const owner = await register('owner');
    for (const key of LOCALIZATION_PERMISSIONS) {
      const permission = await prisma.permission.upsert({
        where: { key },
        update: {},
        create: { key, label: key },
      });
      await prisma.userPermission.create({
        data: { userId: owner.user.id, permissionId: permission.id },
      });
    }
    const token = await tokenFor(owner.email, owner.password);
    const response = await graphql(ADMIN_LANGUAGES, token);
    expect(response.body.data?.adminLocalizationLanguages ?? null).toBeNull();
    // The transport eligibility guard denies before the service runs (LOC-04G):
    // the owner lacks the administrative role, so the denial is FORBIDDEN.
    expect(response.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    const denied = await prisma.auditRecord.count({
      where: { actorId: owner.user.id, result: 'DENIED' },
    });
    expect(denied).toBeGreaterThan(0);
  });

  it('keeps the administrative mutation denied for a guest', async () => {
    const response = await graphql(
      'mutation { setLocalizationLanguageActive(code: "en", isActive: true) { code } }',
    );
    expect(
      response.body.data?.setLocalizationLanguageActive ?? null,
    ).toBeNull();
    expect(response.body.errors?.length).toBeGreaterThan(0);
  });
});
