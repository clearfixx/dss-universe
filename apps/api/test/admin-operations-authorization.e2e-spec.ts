/**
 * 📄 File: apps/api/test/admin-operations-authorization.e2e-spec.ts
 *
 * Purpose: Negative and positive authorization matrix for protected
 * administrative operations (LOC-04E §3). Each denied scenario asserts the
 * concrete error code the transport returns, never only the HTTP status or a
 * null GraphQL payload. The allowed scenario proves that eligibility,
 * elevation, CSRF and the required permission together are sufficient.
 *
 * Operations: REST POST /api/iam/permissions (PermissionsManage) and GraphQL
 * updateCommunityPointRule (CommunityPointsSettingsManage).
 */

import { randomUUID } from 'crypto';

import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AuthenticationPresentationService } from '../src/composition/identity/application/authentication-presentation.service';
import { ADMIN_CSRF_HEADER } from '../src/core/admin-elevation/admin-csrf';
import { PrismaService } from '../src/core/database';
import {
  ADMIN_FIXTURE_PASSWORD,
  createAdministrativeContext,
  expireAdminElevation,
  grantAdministrativeAccess,
  withoutAdminRolePermission,
  unelevatedAdministrativeSession,
  type AdministrativeSession,
} from './helpers/admin-session.fixture';

const REST_PATH = '/api/iam/permissions';
const REST_PERMISSION = 'permissions.manage';
const GRAPHQL_PERMISSION = 'community-points.settings.manage';
const FORUM_STRUCTURE_PERMISSION = 'forum.structure.manage';
const RULE_MUTATION = `mutation Update($input: UpdateCommunityPointRuleInput!) {
  updateCommunityPointRule(input: $input) { key points }
}`;

type GraphqlBody = {
  data?: Record<string, unknown> | null;
  errors?: { extensions?: { code?: string } }[];
};

describe('Administrative operations authorization matrix (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const userIds: string[] = [];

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
    if (prisma && userIds.length > 0) {
      await prisma.auditRecord.deleteMany({
        where: { actorId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  async function plainUser(): Promise<{ id: string; token: string }> {
    const suffix = randomUUID();
    const identity = await app.get(AuthenticationPresentationService).register({
      email: `matrix-${suffix}@dss.test`,
      username: `matrix-${suffix}`,
      password: ADMIN_FIXTURE_PASSWORD,
      displayName: 'Matrix Subject',
    });
    userIds.push(identity.user.id);
    return { id: identity.user.id, token: identity.tokens.accessToken };
  }

  /** Sends the REST create with the given session, or with a bare bearer token. */
  function restCreate(
    session: AdministrativeSession | undefined,
    token: string | undefined,
  ) {
    const req = request(app.getHttpServer()).post(REST_PATH);
    if (session) return req.set(session.headers()).send(restBody());
    return req
      .set(token ? { Authorization: `Bearer ${token}` } : {})
      .send(restBody());
  }

  function restBody() {
    return { key: `matrix.${randomUUID()}`, label: 'Matrix' };
  }

  function graphqlRule(headers: Record<string, string>) {
    return request(app.getHttpServer())
      .post('/api/graphql')
      .set(headers)
      .send({
        query: RULE_MUTATION,
        variables: {
          input: {
            key: 'reputation.positive',
            points: 12,
            dailyLimit: null,
            enabled: true,
          },
        },
      });
  }

  describe('Forum tags and ranking settings', () => {
    const TAG_CREATE = `mutation CreateTag($forumId: ID!, $input: ForumTagInput!) {
      createForumTag(forumId: $forumId, input: $input) { id slug label }
    }`;
    const TAG_UPDATE = `mutation UpdateTag($tagId: ID!, $input: ForumTagInput!) {
      updateForumTag(tagId: $tagId, input: $input) { id slug label }
    }`;
    const RANKING = `mutation Ranking($input: ForumRankingSettingsInput!) {
      updateForumRankingSettings(input: $input) { hotGravitySeconds hotReplyWeight }
    }`;
    const rankingInput = { hotGravitySeconds: 86400, hotReplyWeight: 2 };
    const forumIds: string[] = [];
    const categoryIds: string[] = [];

    async function makeForum(): Promise<string> {
      const suffix = randomUUID().slice(0, 8);
      const category = await prisma.forumCategory.create({
        data: { slug: `matrix-cat-${suffix}`, title: 'Matrix' },
      });
      categoryIds.push(category.id);
      const forum = await prisma.forum.create({
        data: {
          categoryId: category.id,
          slug: `matrix-forum-${suffix}`,
          title: 'Matrix',
        },
      });
      forumIds.push(forum.id);
      return forum.id;
    }

    function gql(
      headers: Record<string, string>,
      query: string,
      variables: object,
    ) {
      return request(app.getHttpServer())
        .post('/api/graphql')
        .set(headers)
        .send({ query, variables });
    }

    afterAll(async () => {
      if (forumIds.length > 0) {
        await prisma.forumTag.deleteMany({
          where: { forumId: { in: forumIds } },
        });
        await prisma.forum.deleteMany({ where: { id: { in: forumIds } } });
      }
      if (categoryIds.length > 0) {
        await prisma.forumCategory.deleteMany({
          where: { id: { in: categoryIds } },
        });
      }
    });

    it('creates a tag for an elevated administrator with the scope it needs', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [FORUM_STRUCTURE_PERMISSION],
      });
      userIds.push(admin.userId);
      const forumId = await makeForum();
      const body = (
        await gql(admin.headers(), TAG_CREATE, {
          forumId,
          input: {
            slug: `tag-${randomUUID().slice(0, 6)}`,
            label: 'Matrix tag',
          },
        }).expect(200)
      ).body as GraphqlBody;
      expect(body.errors).toBeUndefined();
      expect(body.data).toMatchObject({
        createForumTag: { label: 'Matrix tag' },
      });
    });

    it('refuses tag create and update without elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [FORUM_STRUCTURE_PERMISSION],
        elevated: false,
      });
      userIds.push(admin.userId);
      const create = (
        await gql(admin.headers(), TAG_CREATE, {
          forumId: randomUUID(),
          input: { slug: 'tag-denied', label: 'Denied' },
        }).expect(200)
      ).body as GraphqlBody;
      expect(create.errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
      const update = (
        await gql(admin.headers(), TAG_UPDATE, {
          tagId: randomUUID(),
          input: { slug: 'tag-denied', label: 'Denied' },
        }).expect(200)
      ).body as GraphqlBody;
      expect(update.errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
    });

    it('refuses ranking settings without elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [FORUM_STRUCTURE_PERMISSION],
        elevated: false,
      });
      userIds.push(admin.userId);
      const body = (
        await gql(admin.headers(), RANKING, { input: rankingInput }).expect(200)
      ).body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
    });

    it('refuses ranking settings for an elevated administrator without forum.structure.manage', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [],
      });
      userIds.push(admin.userId);
      const body = (
        await withoutAdminRolePermission(
          prisma,
          FORUM_STRUCTURE_PERMISSION,
          () =>
            gql(admin.headers(), RANKING, { input: rankingInput }).expect(200),
        )
      ).body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
      expect(body.data?.updateForumRankingSettings ?? null).toBeNull();
    });

    it('saves ranking settings for an elevated administrator with forum.structure.manage', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [FORUM_STRUCTURE_PERMISSION],
      });
      userIds.push(admin.userId);
      const body = (
        await gql(admin.headers(), RANKING, { input: rankingInput }).expect(200)
      ).body as GraphqlBody;
      expect(body.errors).toBeUndefined();
      expect(body.data).toEqual({
        updateForumRankingSettings: {
          hotGravitySeconds: 86400,
          hotReplyWeight: 2,
        },
      });
    });
  });

  describe('shared admin role link isolation', () => {
    async function linkCount(permissionKey: string): Promise<number> {
      const role = await prisma.role.findUniqueOrThrow({
        where: { name: 'admin' },
      });
      const permission = await prisma.permission.findUniqueOrThrow({
        where: { key: permissionKey },
      });
      return prisma.rolePermission.count({
        where: { roleId: role.id, permissionId: permission.id },
      });
    }

    it('removes the link only inside the scenario and restores it after a throw', async () => {
      const before = await linkCount(GRAPHQL_PERMISSION);
      expect(before).toBe(1);
      await expect(
        withoutAdminRolePermission(prisma, GRAPHQL_PERMISSION, async () => {
          expect(await linkCount(GRAPHQL_PERMISSION)).toBe(0);
          throw new Error('scenario failure');
        }),
      ).rejects.toThrow('scenario failure');
      expect(await linkCount(GRAPHQL_PERMISSION)).toBe(before);
    });

    it('is a no-op when the role does not carry the permission', async () => {
      expect(await linkCount(REST_PERMISSION)).toBe(0);
      const result = await withoutAdminRolePermission(
        prisma,
        REST_PERMISSION,
        () => Promise.resolve('ran'),
      );
      expect(result).toBe('ran');
      expect(await linkCount(REST_PERMISSION)).toBe(0);
    });
  });

  describe('REST: POST /api/iam/permissions', () => {
    it('refuses a guest with 401', async () => {
      const response = await restCreate(undefined, undefined).expect(401);
      expect(response.body).toHaveProperty('statusCode', 401);
    });

    it('refuses an ordinary user without the permission', async () => {
      const user = await plainUser();
      const response = await restCreate(undefined, user.token).expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN' }),
      );
    });

    it('refuses a user holding the permission but not eligible (no admin role) with FORBIDDEN', async () => {
      const user = await plainUser();
      await grantAdministrativeAccess(prisma, user.id, {
        permissions: [REST_PERMISSION],
        eligible: false,
      });
      const response = await restCreate(
        unelevatedAdministrativeSession(user.token),
        undefined,
      ).expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('refuses an eligible administrator without elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
        elevated: false,
      });
      userIds.push(admin.userId);
      const response = await restCreate(admin, undefined).expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'ADMIN_ELEVATION_REQUIRED' }),
      );
    });

    it('refuses an administrator with an expired elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
      });
      userIds.push(admin.userId);
      await expireAdminElevation(prisma, admin.userId);
      const response = await restCreate(admin, undefined).expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'ADMIN_ELEVATION_REQUIRED' }),
      );
    });

    it('refuses a missing CSRF token with FORBIDDEN', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
      });
      userIds.push(admin.userId);
      const response = await request(app.getHttpServer())
        .post(REST_PATH)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send(restBody())
        .expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('refuses a forged CSRF token with FORBIDDEN', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
      });
      userIds.push(admin.userId);
      const response = await request(app.getHttpServer())
        .post(REST_PATH)
        .set(admin.headers({ [ADMIN_CSRF_HEADER]: 'forged.token' }))
        .send(restBody())
        .expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('refuses a foreign Origin even with a valid CSRF token with FORBIDDEN', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
      });
      userIds.push(admin.userId);
      const response = await request(app.getHttpServer())
        .post(REST_PATH)
        .set(admin.headers({ Origin: 'https://evil.example' }))
        .send(restBody())
        .expect(403);
      expect(response.body).toEqual(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('refuses valid elevation and CSRF without the required permission', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [],
      });
      userIds.push(admin.userId);
      const response = await withoutAdminRolePermission(
        prisma,
        REST_PERMISSION,
        () => restCreate(admin, undefined).expect(403),
      );
      expect(response.body).toEqual(
        expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN' }),
      );
    });

    it('allows the authorised administrator: permission, eligibility, elevation and CSRF', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [REST_PERMISSION],
      });
      userIds.push(admin.userId);
      await restCreate(admin, undefined).expect(201);
    });
  });

  describe('GraphQL: updateCommunityPointRule', () => {
    it('refuses a guest with UNAUTHENTICATED', async () => {
      const response = await graphqlRule({});
      const body = response.body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
      expect(body.data?.updateCommunityPointRule ?? null).toBeNull();
    });

    it('refuses an eligible administrator without elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [GRAPHQL_PERMISSION],
        elevated: false,
      });
      userIds.push(admin.userId);
      const body = (await graphqlRule(admin.headers()).expect(200))
        .body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
      expect(body.data?.updateCommunityPointRule ?? null).toBeNull();
    });

    it('refuses an administrator with an expired elevation with ADMIN_ELEVATION_REQUIRED', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [GRAPHQL_PERMISSION],
      });
      userIds.push(admin.userId);
      await expireAdminElevation(prisma, admin.userId);
      const body = (await graphqlRule(admin.headers()).expect(200))
        .body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
    });

    it('refuses a forged CSRF token with FORBIDDEN', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [GRAPHQL_PERMISSION],
      });
      userIds.push(admin.userId);
      const body = (
        await graphqlRule(
          admin.headers({ [ADMIN_CSRF_HEADER]: 'forged.token' }),
        ).expect(200)
      ).body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    });

    it('refuses valid elevation without the required permission', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [],
      });
      userIds.push(admin.userId);
      const body = (
        await withoutAdminRolePermission(prisma, GRAPHQL_PERMISSION, () =>
          graphqlRule(admin.headers()).expect(200),
        )
      ).body as GraphqlBody;
      expect(body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
      expect(body.data?.updateCommunityPointRule ?? null).toBeNull();
    });

    it('allows the authorised administrator: permission, eligibility, elevation and CSRF', async () => {
      const admin = await createAdministrativeContext(app, prisma, {
        permissions: [GRAPHQL_PERMISSION],
      });
      userIds.push(admin.userId);
      const body = (await graphqlRule(admin.headers()).expect(200))
        .body as GraphqlBody;
      expect(body.errors).toBeUndefined();
      expect(body.data?.updateCommunityPointRule).toBeDefined();
    });
  });
});
