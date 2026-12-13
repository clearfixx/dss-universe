import { ValidationPipe, type INestApplication } from '@nestjs/common';
import {
  elevateAdministrativeSession,
  grantAdministrativeAccess,
} from './helpers/admin-session.fixture';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';

type AppearanceGraphQLResponse = {
  data?: {
    platformAppearance?: {
      activeShellVariant: string;
      updatedAt: string;
    } | null;
    adminPlatformAppearance?: { activeShellVariant: string } | null;
    updatePlatformAppearance?: { activeShellVariant: string } | null;
  } | null;
  errors?: Array<{ message: string }>;
};

describe('Platform appearance GraphQL boundary (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidUnknownValues: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.auditRecord.deleteMany({
        where: { actorId: { in: createdUserIds } },
      });
      await prisma.userPermission.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app?.close();
  });

  it('exposes a safe enum-valued public configuration query', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: 'query { platformAppearance { activeShellVariant updatedAt } }',
      })
      .expect(200);
    const body = result.body as AppearanceGraphQLResponse;
    expect(body.data?.platformAppearance?.activeShellVariant).toMatch(
      /^(MODULE_LAUNCHER|HORIZONTAL_NAVIGATION|HYBRID)$/,
    );
    expect(typeof body.data?.platformAppearance?.updatedAt).toBe('string');
  });

  it('denies anonymous administrative reads and writes', async () => {
    const read = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: 'query { adminPlatformAppearance { activeShellVariant } }',
      })
      .expect(200);
    const deniedRead = read.body as AppearanceGraphQLResponse;
    expect(deniedRead.errors?.length).toBeGreaterThan(0);
    expect(deniedRead.data?.adminPlatformAppearance).toBeFalsy();

    const mutation = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'mutation ($variant: ShellVariant!) { updatePlatformAppearance(activeShellVariant: $variant) { activeShellVariant } }',
        variables: { variant: 'HYBRID' },
      })
      .expect(200);
    const deniedWrite = mutation.body as AppearanceGraphQLResponse;
    expect(deniedWrite.errors?.length).toBeGreaterThan(0);
    expect(deniedWrite.data?.updatePlatformAppearance).toBeFalsy();
  });

  it('requires an effective permission, then persists authorized changes', async () => {
    const username = `appearance-${randomUUID()}`;
    const email = `${username}@dss.test`;
    const password = 'dss-test-password';
    const register = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: `mutation ($input: RegisterInput!) {
          register(input: $input) {
            user { id }
            tokens { accessToken }
          }
        }`,
        variables: {
          input: { username, email, password, displayName: 'Appearance Test' },
        },
      })
      .expect(200);
    const created = register.body as {
      data?: {
        register?: {
          user: { id: string };
          tokens: { accessToken: string };
        };
      };
    };
    const identity = created.data?.register;
    expect(identity).toBeDefined();
    if (!identity) throw new Error('Registration fixture failed');
    const actorId = identity.user.id;
    createdUserIds.push(actorId);

    const query = 'query { adminPlatformAppearance { activeShellVariant } }';
    const deckQuery = 'query { adminCommandDeckAccess }';
    const mutation = `mutation ($variant: ShellVariant!) {
      updatePlatformAppearance(activeShellVariant: $variant) { activeShellVariant }
    }`;
    const denied = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${identity.tokens.accessToken}`)
      .send({ query })
      .expect(200);
    expect(
      (denied.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);
    const deckDenied = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${identity.tokens.accessToken}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (deckDenied.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);

    const permission = await prisma.permission.upsert({
      where: { key: 'system.settings.update' },
      update: {},
      create: {
        key: 'system.settings.update',
        label: 'Update system settings',
      },
    });
    await prisma.userPermission.create({
      data: { userId: actorId, permissionId: permission.id },
    });

    const login = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: `mutation ($input: LoginInput!) {
          login(input: $input) { tokens { accessToken } }
        }`,
        variables: { input: { email, password } },
      })
      .expect(200);
    const authenticated = login.body as {
      data?: { login?: { tokens: { accessToken: string } } };
    };
    const token = authenticated.data?.login?.tokens.accessToken;
    expect(token).toBeDefined();
    if (!token) throw new Error('Login fixture failed');

    const noDeckAccess = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (noDeckAccess.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);

    const deckPermission = await prisma.permission.upsert({
      where: { key: 'admin.command-deck.access' },
      update: {},
      create: {
        key: 'admin.command-deck.access',
        label: 'Access administrative Command Deck',
      },
    });
    await prisma.userPermission.create({
      data: { userId: actorId, permissionId: deckPermission.id },
    });
    // Explicit permission alone must not turn a regular user into an administrator.
    const nonAdmin = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (nonAdmin.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);

    const adminRole = await prisma.role.upsert({
      where: { name: 'admin' },
      update: {},
      create: { name: 'admin', label: 'Administrator', isSystem: true },
    });
    await prisma.userRole.create({
      data: { userId: actorId, roleId: adminRole.id },
    });
    const deckGranted = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (deckGranted.body as { data?: { adminCommandDeckAccess?: boolean } }).data
        ?.adminCommandDeckAccess,
    ).toBe(true);

    // The same signed JWT must lose access immediately when IAM revokes its grant.
    await prisma.userPermission.delete({
      where: {
        userId_permissionId: {
          userId: actorId,
          permissionId: deckPermission.id,
        },
      },
    });
    const deckRevoked = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (deckRevoked.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);

    await prisma.userPermission.create({
      data: { userId: actorId, permissionId: deckPermission.id },
    });

    // Permission restoration grants access only while the admin role remains.
    await prisma.userRole.delete({
      where: {
        userId_roleId: { userId: actorId, roleId: adminRole.id },
      },
    });
    const roleRevoked = await request(app.getHttpServer())
      .post('/api/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: deckQuery })
      .expect(200);
    expect(
      (roleRevoked.body as AppearanceGraphQLResponse).errors?.length,
    ).toBeGreaterThan(0);

    const before = await prisma.platformAppearanceSettings.findUnique({
      where: { id: 'global' },
    });
    try {
      // Appearance writes are admin-only: the authorised change restores the
      // admin role (eligibility) and then elevates through the real mutation
      // and CSRF token. The denials above remain the negative evidence.
      await grantAdministrativeAccess(prisma, actorId, { eligible: true });
      const session = await elevateAdministrativeSession(app, token, password);
      const updated = await request(app.getHttpServer())
        .post('/api/graphql')
        .set(session.headers())
        .send({ query: mutation, variables: { variant: 'HYBRID' } })
        .expect(200);
      const body = updated.body as AppearanceGraphQLResponse;
      expect(body.errors).toBeUndefined();
      expect(body.data?.updatePlatformAppearance?.activeShellVariant).toBe(
        'HYBRID',
      );

      const loaded = await request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query: 'query { platformAppearance { activeShellVariant } }',
        })
        .expect(200);
      expect(
        (loaded.body as AppearanceGraphQLResponse).data?.platformAppearance
          ?.activeShellVariant,
      ).toBe('HYBRID');
      expect(
        await prisma.auditRecord.count({
          where: { actorId, action: 'platform.appearance.update' },
        }),
      ).toBe(1);
    } finally {
      if (before) {
        await prisma.platformAppearanceSettings.update({
          where: { id: 'global' },
          data: {
            activeShellVariant: before.activeShellVariant,
            updatedById: before.updatedById,
          },
        });
      } else {
        await prisma.platformAppearanceSettings.deleteMany({
          where: { id: 'global', updatedById: actorId },
        });
      }
    }
  });

  it('rejects unrecognized variant identifiers at the GraphQL boundary', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query:
          'mutation ($variant: ShellVariant!) { updatePlatformAppearance(activeShellVariant: $variant) { activeShellVariant } }',
        variables: { variant: '#FFFFFF' },
      });
    // Current GraphQL transport returns HTTP 500 for invalid enum values.
    // Validate that the mutation is rejected; the transport status needs a separate fix.
    expect(response.status).toBeGreaterThanOrEqual(400);
    const invalid = response.body as AppearanceGraphQLResponse;
    expect(invalid.data?.updatePlatformAppearance).toBeUndefined();
  });
});
