/**
 * 📄 File: apps/api/test/localization-admin-boundary.e2e-spec.ts
 *
 * Purpose: LOC-04G G1. Production wiring of the Localization administrative
 * boundary. The app boots without overriding ADMIN_SESSION_BOUNDARY, so every
 * request goes through the real AdminSessionBoundaryImpl, the real guards, the
 * real CSRF check and the real elevation lifecycle. Each denied scenario proves
 * that the write did not happen. No mocked boundary, no production bypass.
 */
import { randomUUID } from 'crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';
import { ADMIN_CSRF_HEADER } from '../src/core/admin-elevation/admin-csrf';
import { PrismaService } from '../src/core/database';
import { AdminElevationError } from '../src/core/admin-elevation/admin-elevation.errors';
import { AdminElevationService } from '../src/core/admin-elevation/admin-elevation.service';
import { AdminSessionBoundaryImpl } from '../src/modules/localization/infrastructure/admin-session-boundary.impl';
import { ADMIN_SESSION_BOUNDARY } from '../src/modules/localization/domain/localization.rules';
import {
  ADMIN_FIXTURE_PASSWORD,
  createAdministrativeContext,
  expireAdminElevation,
  grantAdministrativeAccess,
  unelevatedAdministrativeSession,
  type AdministrativeSession,
} from './helpers/admin-session.fixture';

jest.setTimeout(180_000);

const CREATE_LANGUAGE = `mutation Create($input: CreateLanguageInput!) {
  createLocalizationLanguage(input: $input) { code name isActive }
}`;

const CANDIDATE_CODES = [
  'sv',
  'da',
  'fi',
  'nb',
  'el',
  'ro',
  'hu',
  'cs',
  'sk',
  'bg',
  'pt',
  'it',
  'nl',
  'pl',
  'tr',
  'lt',
  'lv',
  'et',
];
const codes: string[] = [];
let nextCandidate = 0;
/** Valid, unused BCP-47 code; each scenario takes the next one. */
const newCode = () => {
  const code = CANDIDATE_CODES[nextCandidate++];
  if (!code) throw new Error('Out of candidate language codes.');
  codes.push(code);
  return code;
};

type Body = {
  data?: Record<string, unknown> | null;
  errors?: { message?: string; extensions?: { code?: string } }[];
};

describe('Localization administrative boundary, production wiring (LOC-04G G1, e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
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
    await prisma.localizationLanguage.deleteMany({
      where: { code: { in: codes } },
    });
    await app.close();
  });

  it('binds the production boundary, not the test double', () => {
    expect(app.get(ADMIN_SESSION_BOUNDARY)).toBeInstanceOf(
      AdminSessionBoundaryImpl,
    );
  });

  /** Sends the mutation and returns the body; never throws on GraphQL errors. */
  const send = async (
    session: { accessToken: string; headers?: unknown } | null,
    headers: Record<string, string>,
    code: string,
  ): Promise<Body> => {
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(headers)
      .send({
        query: CREATE_LANGUAGE,
        variables: { input: { code, name: 'G1 test language' } },
      });
    return response.body as Body;
  };

  const exists = async (code: string) =>
    (await prisma.localizationLanguage.count({ where: { code } })) > 0;

  /** Asserts denial: a GraphQL error, no payload, and no write. */
  const expectDenied = async (body: Body, code: string, expected: string) => {
    expect(body.errors?.length ?? 0).toBeGreaterThan(0);
    expect(body.data?.createLocalizationLanguage ?? null).toBeNull();
    expect(await exists(code)).toBe(false);
    expect(body.errors?.[0]?.extensions?.code).toBe(expected);
  };

  it('denies a guest without a token', async () => {
    const code = newCode();
    const body = await send(null, { Origin: 'http://localhost:3000' }, code);
    await expectDenied(body, code, 'UNAUTHENTICATED');
  });

  it('denies an ordinary signed-in user without administrative eligibility', async () => {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `ordinary-${suffix}@dss.test`,
      username: `ordinary-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Ordinary G1',
    });
    const code = newCode();
    const body = await send(
      null,
      {
        Authorization: `Bearer ${identity.tokens.accessToken}`,
        Origin: 'http://localhost:3000',
      },
      code,
    );
    await expectDenied(body, code, 'FORBIDDEN');
  });

  it('denies an eligible administrator who lacks the localization permission', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: [],
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'FORBIDDEN');
  });

  it('denies an owner-level administrator without elevation', async () => {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `unelevated-${suffix}@dss.test`,
      username: `unelevated-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Unelevated G1',
    });
    await grantAdministrativeAccess(prisma, identity.user.id, {
      permissions: ['localization.languages.manage'],
    });
    const session: AdministrativeSession = unelevatedAdministrativeSession(
      identity.tokens.accessToken,
    );
    const code = newCode();
    const body = await send(null, session.headers(), code);
    await expectDenied(body, code, 'ADMIN_ELEVATION_REQUIRED');
  });

  it('denies once the elevation has expired', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    await expireAdminElevation(prisma, admin.userId);
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'ADMIN_ELEVATION_REQUIRED');
  });

  it('denies a request without the CSRF token', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const code = newCode();
    const headers = admin.headers();
    delete headers[ADMIN_CSRF_HEADER];
    const body = await send(null, headers, code);
    await expectDenied(body, code, 'FORBIDDEN');
  });

  it('denies a request with an incorrect CSRF token', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const code = newCode();
    const body = await send(
      null,
      admin.headers({ [ADMIN_CSRF_HEADER]: 'forged-token' }),
      code,
    );
    await expectDenied(body, code, 'FORBIDDEN');
  });

  it('denies after a manual lock', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const lock = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(admin.headers())
      .send({ query: 'mutation { lockAdminSession { elevated } }' });
    expect(lock.status).toBe(200);
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'ADMIN_ELEVATION_REQUIRED');
  });

  it('denies a key-creation mutation without elevation and writes nothing', async () => {
    const suffix = randomUUID().slice(0, 8);
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `keydeny-${suffix}@dss.test`,
      username: `keydeny-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Key deny G6',
    });
    await grantAdministrativeAccess(prisma, identity.user.id, {
      permissions: ['localization.keys.manage'],
    });
    const session = unelevatedAdministrativeSession(
      identity.tokens.accessToken,
    );
    const key = `g6.denied.k${suffix}`;
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(session.headers())
      .send({
        query:
          'mutation D($input: CreateKeyInput!) { createLocalizationKey(input: $input) { key } }',
        variables: { input: { key, sourceUk: 'Заборонено' } },
      });
    const body = response.body as Body;
    expect(body.data?.createLocalizationKey ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe('ADMIN_ELEVATION_REQUIRED');
    expect(await prisma.localizationKey.count({ where: { key } })).toBe(0);
  });

  it('allows an elevated, eligible administrator with the required permission', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    expect(body.errors).toBeUndefined();
    expect(body.data?.createLocalizationLanguage).toEqual(
      expect.objectContaining({ code, isActive: false }),
    );
    expect(await exists(code)).toBe(true);
  });

  const latestSession = async (userId: string) =>
    prisma.session.findFirstOrThrow({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

  it('denies after the main session is revoked (logout)', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const session = await latestSession(admin.userId);
    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'UNAUTHENTICATED');
  });

  it('denies after the authority version changes', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    await prisma.user.update({
      where: { id: admin.userId },
      data: { authVersion: { increment: 1 } },
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'UNAUTHENTICATED');
  });

  it('denies on idle expiry alone', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    await prisma.adminElevation.updateMany({
      where: { userId: admin.userId, endedAt: null },
      data: {
        elevatedAt: new Date(Date.now() - 180_000),
        lastActivityAt: new Date(Date.now() - 120_000),
        idleExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'ADMIN_ELEVATION_REQUIRED');
  });

  it('denies on absolute expiry alone', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    await prisma.adminElevation.updateMany({
      where: { userId: admin.userId, endedAt: null },
      // The schema orders elevatedAt <= lastActivityAt <= idleExpiresAt <=
      // absoluteExpiresAt, so idle must also be past for absolute to be past.
      data: {
        elevatedAt: new Date(Date.now() - 180_000),
        lastActivityAt: new Date(Date.now() - 120_000),
        idleExpiresAt: new Date(Date.now() - 90_000),
        absoluteExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code, 'ADMIN_ELEVATION_REQUIRED');
  });

  it('fails closed when the elevation check itself fails', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const elevation = app.get(AdminElevationService);
    const spy = jest
      .spyOn(elevation, 'assertElevated')
      .mockRejectedValueOnce(new Error('simulated storage outage'));
    try {
      const code = newCode();
      const body = await send(null, admin.headers(), code);
      expect(body.data?.createLocalizationLanguage ?? null).toBeNull();
      expect(body.errors?.length ?? 0).toBeGreaterThan(0);
      expect(await exists(code)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it('fails closed with a denial when the elevation store reports unavailable', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const elevation = app.get(AdminElevationService);
    const spy = jest
      .spyOn(elevation, 'assertElevated')
      .mockRejectedValueOnce(new AdminElevationError('SERVICE_UNAVAILABLE'));
    try {
      const code = newCode();
      const body = await send(null, admin.headers(), code);
      await expectDenied(body, code, 'SERVICE_UNAVAILABLE');
    } finally {
      spy.mockRestore();
    }
  });

  const LANGUAGE_LIST = 'query { adminLocalizationLanguages { code } }';

  const readList = async (headers: Record<string, string>): Promise<Body> => {
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(headers)
      .send({ query: LANGUAGE_LIST });
    return response.body as Body;
  };

  it('denies the administrative language list without elevation', async () => {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `read-${suffix}@dss.test`,
      username: `read-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Read G1',
    });
    await grantAdministrativeAccess(prisma, identity.user.id, {
      permissions: ['localization.languages.manage'],
    });
    const session = unelevatedAdministrativeSession(
      identity.tokens.accessToken,
    );
    const body = await readList(session.headers());
    expect(body.data?.adminLocalizationLanguages ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe('ADMIN_ELEVATION_REQUIRED');
  });

  it('denies the administrative language list without a CSRF token', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const headers = admin.headers();
    delete headers[ADMIN_CSRF_HEADER];
    const body = await readList(headers);
    expect(body.data?.adminLocalizationLanguages ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  });

  it('allows the administrative language list with elevation, CSRF and permission', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const body = await readList(admin.headers());
    expect(body.errors).toBeUndefined();
    expect(Array.isArray(body.data?.adminLocalizationLanguages)).toBe(true);
  });

  const OVERVIEW =
    'query { adminLocalizationOverview { languageTotal activeLanguageTotal liveKeyTotal retiredKeyTotal systemKeyTotal customKeyTotal } }';

  it('denies the overview without elevation', async () => {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `overview-${suffix}@dss.test`,
      username: `overview-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Overview G3',
    });
    await grantAdministrativeAccess(prisma, identity.user.id, {
      permissions: [
        'localization.languages.manage',
        'localization.keys.manage',
      ],
    });
    const session = unelevatedAdministrativeSession(
      identity.tokens.accessToken,
    );
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(session.headers())
      .send({ query: OVERVIEW });
    const body = response.body as Body;
    expect(body.data?.adminLocalizationOverview ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe('ADMIN_ELEVATION_REQUIRED');
  });

  it('returns counts that match the database for an authorised administrator', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: [
        'localization.languages.manage',
        'localization.keys.manage',
      ],
    });
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(admin.headers())
      .send({ query: OVERVIEW });
    const body = response.body as Body;
    expect(body.errors).toBeUndefined();
    const overview = body.data?.adminLocalizationOverview as Record<
      string,
      number
    >;
    const [languages, active, live, retired, system, custom] =
      await Promise.all([
        prisma.localizationLanguage.count(),
        prisma.localizationLanguage.count({ where: { isActive: true } }),
        prisma.localizationKey.count({ where: { retiredAt: null } }),
        prisma.localizationKey.count({ where: { retiredAt: { not: null } } }),
        prisma.localizationKey.count({
          where: { retiredAt: null, origin: 'SYSTEM' },
        }),
        prisma.localizationKey.count({
          where: { retiredAt: null, origin: 'CUSTOM' },
        }),
      ]);
    expect(overview).toEqual({
      languageTotal: languages,
      activeLanguageTotal: active,
      liveKeyTotal: live,
      retiredKeyTotal: retired,
      systemKeyTotal: system,
      customKeyTotal: custom,
    });
    expect(system + custom).toBe(live);
  });

  const KEY_LIST =
    'query L($filter: KeyFilterInput) { adminLocalizationKeys(filter: $filter) { total page pageSize items { key } } }';
  const CREATE_KEY =
    'mutation C($input: CreateKeyInput!) { createLocalizationKey(input: $input) { key } }';
  const HISTORY =
    'query H($filter: HistoryFilterInput) { adminLocalizationHistory(filter: $filter) { total page pageSize items { id action } } }';

  const runQuery = async (
    headers: Record<string, string>,
    query: string,
    variables: Record<string, unknown>,
  ): Promise<Body> => {
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .set(headers)
      .send({ query, variables });
    return response.body as Body;
  };

  it('hides retired keys by default and shows them only when asked', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.keys.manage'],
    });
    const key = `g5.retired.k${randomUUID().slice(0, 8)}`;
    const created = await runQuery(admin.headers(), CREATE_KEY, {
      input: { key, sourceUk: 'Текст' },
    });
    expect(created.errors).toBeUndefined();
    await prisma.localizationKey.update({
      where: { key },
      data: { retiredAt: new Date() },
    });

    const hidden = await runQuery(admin.headers(), KEY_LIST, {
      filter: { search: key },
    });
    expect(hidden.data?.adminLocalizationKeys).toMatchObject({ total: 0 });

    const shown = await runQuery(admin.headers(), KEY_LIST, {
      filter: { search: key, includeRetired: true },
    });
    expect(shown.data?.adminLocalizationKeys).toMatchObject({
      total: 1,
      items: [{ key }],
    });
    await prisma.localizationKey.deleteMany({ where: { key } });
  });

  it('pages the key list in the database with a correct total', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.keys.manage'],
    });
    const body = await runQuery(admin.headers(), KEY_LIST, {
      filter: { pageSize: 1, page: 1 },
    });
    const total = await prisma.localizationKey.count({
      where: { retiredAt: null },
    });
    expect(body.errors).toBeUndefined();
    expect(body.data?.adminLocalizationKeys).toMatchObject({
      total,
      page: 1,
      pageSize: 1,
    });
    expect(
      (body.data?.adminLocalizationKeys as { items: unknown[] }).items.length,
    ).toBeLessThanOrEqual(1);
  });

  it('denies the history page without the history permission', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.keys.manage'],
    });
    const body = await runQuery(admin.headers(), HISTORY, { filter: {} });
    expect(body.data?.adminLocalizationHistory ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  });

  it('returns a bounded history page for an authorised administrator', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.history.read'],
    });
    const body = await runQuery(admin.headers(), HISTORY, {
      filter: { pageSize: 1, page: 1 },
    });
    expect(body.errors).toBeUndefined();
    const page = body.data?.adminLocalizationHistory as {
      total: number;
      items: unknown[];
      pageSize: number;
    };
    expect(page.pageSize).toBe(1);
    expect(page.items.length).toBeLessThanOrEqual(1);
    expect(page.total).toBe(
      await prisma.localizationTranslationHistory.count(),
    );
  });
});
