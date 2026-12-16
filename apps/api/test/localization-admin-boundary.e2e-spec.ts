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
  const expectDenied = async (body: Body, code: string) => {
    expect(body.errors?.length ?? 0).toBeGreaterThan(0);
    expect(body.data?.createLocalizationLanguage ?? null).toBeNull();
    expect(await exists(code)).toBe(false);
    return body.errors?.[0]?.extensions?.code;
  };

  it('denies a guest without a token', async () => {
    const code = newCode();
    const body = await send(null, { Origin: 'http://localhost:3000' }, code);
    await expectDenied(body, code);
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
    await expectDenied(body, code);
  });

  it('denies an eligible administrator who lacks the localization permission', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: [],
    });
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code);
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
    await expectDenied(body, code);
  });

  it('denies once the elevation has expired', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    await expireAdminElevation(prisma, admin.userId);
    const code = newCode();
    const body = await send(null, admin.headers(), code);
    await expectDenied(body, code);
  });

  it('denies a request without the CSRF token', async () => {
    const admin = await createAdministrativeContext(app, prisma, {
      permissions: ['localization.languages.manage'],
    });
    const code = newCode();
    const headers = admin.headers();
    delete headers[ADMIN_CSRF_HEADER];
    const body = await send(null, headers, code);
    await expectDenied(body, code);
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
    await expectDenied(body, code);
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
    await expectDenied(body, code);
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
});
