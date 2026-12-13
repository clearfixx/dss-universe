/**
 * 📄 File: apps/api/test/helpers/admin-session.fixture.ts
 *
 * Purpose: Centralised administrative test context (LOC-04E).
 *
 * The helper builds only the real preconditions of an administrative call:
 * the admin role when eligibility is needed, direct grants only for the named
 * permissions, a real sign-in and a real elevation through the GraphQL mutation
 * with a real CSRF token. Guards are never bypassed, and tests never receive
 * Owner or Administrator unless a scenario names it. Denied scenarios use the
 * same primitives: skip elevation, expire it, forge the CSRF token, or send a
 * foreign Origin.
 */

import { randomUUID } from 'crypto';

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AuthenticationPresentationService } from '@api/composition/identity/application/authentication-presentation.service';
import { ADMIN_CSRF_HEADER } from '@api/core/admin-elevation/admin-csrf';
import { PrismaService } from '@api/core/database';
import { Permission } from '@api/core/authorization/enums/permission.registry';

export const ADMIN_FIXTURE_PASSWORD = 'admin-fixture-password-123';

const ADMIN_ROLE_NAME = 'admin';
/**
 * The origin the guard accepts, read at request time exactly as the guard does,
 * so the fixture never sends an origin the application would refuse.
 */
function allowedOrigin(): string {
  return (process.env.WEB_ORIGINS ?? 'http://localhost:3000')
    .split(',')[0]
    .trim();
}

export interface AdministrativeGrant {
  /** Direct grants beyond the eligibility permission. */
  readonly permissions?: readonly string[];
  /** Admin role, required by AdminEligibilityGuard. Default: true. */
  readonly eligible?: boolean;
}

export interface AdministrativeSession {
  readonly accessToken: string;
  /** Session-bound CSRF token; undefined when the session is not elevated. */
  readonly csrfToken: string | undefined;
  /** Headers of an administrative request authorised by this session. */
  headers(overrides?: Record<string, string>): Record<string, string>;
}

export interface AdministrativeContext extends AdministrativeSession {
  readonly userId: string;
}

/** Grants the requested authority to a user; authority is read per request. */
export async function grantAdministrativeAccess(
  prisma: PrismaService,
  userId: string,
  grant: AdministrativeGrant = {},
): Promise<void> {
  if (grant.eligible ?? true) {
    const role = await prisma.role.upsert({
      where: { name: ADMIN_ROLE_NAME },
      update: {},
      create: { name: ADMIN_ROLE_NAME, label: 'Administrator', isSystem: true },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      update: {},
      create: { userId, roleId: role.id },
    });
  }
  const keys = new Set<string>([
    Permission.AdminCommandDeckAccess,
    ...(grant.permissions ?? []),
  ]);
  for (const key of keys) {
    const permission = await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, label: key },
    });
    await prisma.userPermission.upsert({
      where: { userId_permissionId: { userId, permissionId: permission.id } },
      update: {},
      create: { userId, permissionId: permission.id },
    });
  }
}

/** Elevates an already signed-in session through the real GraphQL mutation. */
export async function elevateAdministrativeSession(
  app: INestApplication<App>,
  accessToken: string,
  password = ADMIN_FIXTURE_PASSWORD,
): Promise<AdministrativeSession> {
  const csrfToken = await fetchCsrf(app, accessToken);
  await elevate(app, accessToken, csrfToken, password);
  return sessionOf(accessToken, csrfToken);
}

/** Session without elevation: eligible but not confirmed by a password. */
export function unelevatedAdministrativeSession(
  accessToken: string,
): AdministrativeSession {
  return sessionOf(accessToken, undefined);
}

/** Registers a user, grants the requested authority, and elevates by default. */
export async function createAdministrativeContext(
  app: INestApplication<App>,
  prisma: PrismaService,
  options: AdministrativeGrant & { elevated?: boolean } = {},
): Promise<AdministrativeContext> {
  const suffix = randomUUID();
  const identity = await app.get(AuthenticationPresentationService).register({
    email: `admin-${suffix}@dss.test`,
    username: `admin-${suffix}`,
    password: ADMIN_FIXTURE_PASSWORD,
    displayName: 'Administrative Fixture',
  });
  await grantAdministrativeAccess(prisma, identity.user.id, options);
  // Authority is read from the database on every request, so the session
  // issued at registration sees the grants made above.
  const session =
    (options.elevated ?? true)
      ? await elevateAdministrativeSession(app, identity.tokens.accessToken)
      : unelevatedAdministrativeSession(identity.tokens.accessToken);
  return { ...session, userId: identity.user.id };
}

function sessionOf(
  accessToken: string,
  csrfToken: string | undefined,
): AdministrativeSession {
  return {
    accessToken,
    csrfToken,
    headers(overrides = {}) {
      return {
        Authorization: `Bearer ${accessToken}`,
        ...(csrfToken ? { [ADMIN_CSRF_HEADER]: csrfToken } : {}),
        Origin: allowedOrigin(),
        ...overrides,
      };
    },
  };
}

async function fetchCsrf(
  app: INestApplication<App>,
  accessToken: string,
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/api/graphql')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ query: 'query { adminCsrfToken { token } }' })
    .expect(200);
  const body = response.body as {
    data?: { adminCsrfToken?: { token: string } };
  };
  const token = body.data?.adminCsrfToken?.token;
  if (!token) throw new Error('Fixture could not obtain an admin CSRF token.');
  return token;
}

async function elevate(
  app: INestApplication<App>,
  accessToken: string,
  csrfToken: string,
  password: string,
): Promise<void> {
  const response = await request(app.getHttpServer())
    .post('/api/graphql')
    .set('Authorization', `Bearer ${accessToken}`)
    .set(ADMIN_CSRF_HEADER, csrfToken)
    .set('Origin', allowedOrigin())
    .send({
      query:
        'mutation Elevate($input: ElevateAdminSessionInput!) { elevateAdminSession(input: $input) { elevated } }',
      variables: { input: { currentPassword: password } },
    })
    .expect(200);
  const body = response.body as {
    data?: { elevateAdminSession?: { elevated: boolean } };
    errors?: { message?: string; extensions?: { code?: string } }[];
  };
  if (body.data?.elevateAdminSession?.elevated !== true) {
    // Report only the error code and its fixed message: never the password,
    // token or CSRF value.
    const error = body.errors?.[0];
    throw new Error(
      `Fixture elevation was not granted (${error?.extensions?.code ?? 'NO_CODE'}: ${error?.message ?? 'no message'}).`,
    );
  }
}

/**
 * Moves the user's open elevation past its idle and absolute deadlines in
 * consistent order, so the next administrative call sees it as expired.
 */
export async function expireAdminElevation(
  prisma: PrismaService,
  userId: string,
): Promise<void> {
  const now = Date.now();
  await prisma.adminElevation.updateMany({
    where: { userId, endedAt: null },
    data: {
      elevatedAt: new Date(now - 3 * 60_000),
      lastActivityAt: new Date(now - 2 * 60_000),
      idleExpiresAt: new Date(now - 60_000),
      absoluteExpiresAt: new Date(now - 60_000),
    },
  });
}

/**
 * Runs a scenario with one permission removed from the shared admin role, then
 * restores the link. Eligible administrators inherit the role's permissions, so
 * "eligible but missing this permission" can only be set up this way. The link
 * is restored in finally, even when the scenario fails.
 */
export async function withoutAdminRolePermission<T>(
  prisma: PrismaService,
  key: string,
  run: () => Promise<T>,
): Promise<T> {
  const role = await prisma.role.findUnique({
    where: { name: ADMIN_ROLE_NAME },
  });
  const permission = await prisma.permission.findUnique({ where: { key } });
  if (!role || !permission) return run();
  const link = { roleId: role.id, permissionId: permission.id };
  const existing = await prisma.rolePermission.findUnique({
    where: { roleId_permissionId: link },
  });
  if (!existing) return run();
  await prisma.rolePermission.delete({ where: { roleId_permissionId: link } });
  try {
    return await run();
  } finally {
    await prisma.rolePermission.create({ data: link });
  }
}
