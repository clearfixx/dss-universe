/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Community Points E2E
 * 📄 File: apps/api/test/community-points-ledger.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Verifies idempotent awards, daily caps, GraphQL history, reversals and
 * PostgreSQL immutability.
 * Opt-in stage timings preserve real operations and never log credentials.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import { Test, type TestingModule } from '@nestjs/testing';
import type { IntegrationEventJob } from '@dss/jobs';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from './../src/app.module';
import {
  createAdministrativeContext,
  type AdministrativeContext,
} from './helpers/admin-session.fixture';
import { PrismaService } from './../src/core/database';
import { CommunityPointsService } from './../src/modules/community-points/application/services/community-points.service';

type RegisteredUser = {
  id: string;
  email: string;
  accessToken: string;
};

describe('Community Points Ledger (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let points: CommunityPointsService;
  let user: RegisteredUser;
  let moderator: RegisteredUser;
  let reorderedUser: RegisteredUser;
  let moderatorToken: string;
  let settingsAdmin: AdministrativeContext;
  const tracing = process.env.DSS_POINTS_E2E_TIMINGS === '1';
  let sequence = 0;
  let scenarioStarted = 0;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidUnknownValues: true,
      }),
    );
    await measure('fixture.init', () => app.init());
    prisma = app.get(PrismaService);
    points = app.get(CommunityPointsService);
  });

  beforeAll(async () => {
    user = await register('points-user');
  });

  beforeAll(async () => {
    moderator = await register('points-moderator');
  });

  beforeAll(async () => {
    reorderedUser = await register('points-reordered');
  });

  beforeAll(async () => {
    const permissions = await prisma.permission.findMany({
      where: {
        key: {
          in: ['community-points.reverse'],
        },
      },
      select: { id: true },
    });
    expect(permissions).toHaveLength(1);
    await prisma.userPermission.createMany({
      data: permissions.map((permission) => ({
        userId: moderator.id,
        permissionId: permission.id,
      })),
    });
    moderatorToken = await login(moderator.email);
    // Rule settings are admin-only: a separate eligible administrator performs
    // the update, so the moderator keeps only the reversal authority.
    settingsAdmin = await createAdministrativeContext(app, prisma, {
      permissions: ['community-points.settings.manage'],
    });
  });

  afterAll(async () => {
    await measure('cleanup.outbox', () =>
      prisma.outboxEvent.deleteMany({
        where: { producer: 'dss.api.community-points' },
      }),
    );
    await measure('cleanup.app', () => app.close());
  });

  it('keeps event awards idempotent, capped, explainable and reversible', async () => {
    scenarioStarted = performance.now();
    await prisma.communityPointRule.update({
      where: { key: 'reputation.positive' },
      data: { dailyLimit: 2, points: 10, enabled: true },
    });

    const firstEvent = reputationEvent(
      user.id,
      `event-points-1-${user.id}`,
      `source-1-${user.id}`,
    );
    const concurrent = await Promise.all([
      consume(firstEvent),
      consume(firstEvent),
    ]);
    expect(concurrent.map((result) => result.status).sort()).toEqual([
      'AWARDED',
      'DUPLICATE',
    ]);
    const firstEntry = concurrent.find((result) => result.entry)?.entry;
    expect(firstEntry).toMatchObject({
      userId: user.id,
      points: 10,
      ruleKey: 'reputation.positive',
      sourceId: `source-1-${user.id}`,
    });

    await expect(
      consume(
        reputationEvent(
          user.id,
          `event-points-2-${user.id}`,
          `source-2-${user.id}`,
        ),
      ),
    ).resolves.toMatchObject({ status: 'AWARDED' });
    await expect(
      consume(
        reputationEvent(
          user.id,
          `event-points-3-${user.id}`,
          `source-3-${user.id}`,
        ),
      ),
    ).resolves.toEqual({ status: 'CAPPED', entry: null });
    await expect(consume(firstEvent)).resolves.toEqual({
      status: 'DUPLICATE',
      entry: null,
    });

    const historyBefore = await history(user.id, user.accessToken);
    expect(historyBefore).toMatchObject({
      balance: 20,
      total: 2,
    });
    expect(
      (
        historyBefore.items as Array<{
          reason: string;
          sourceType: string;
          reversal: unknown;
        }>
      )[0],
    ).toMatchObject({
      reason: 'Community activity reward: reputation.positive.',
      sourceType: 'ReputationEntry',
      reversal: null,
    });

    const entryId = firstEntry?.id;
    expect(entryId).toBeDefined();

    const reversed = await measure('graphql.reverse', () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', `Bearer ${moderatorToken}`)
        .send({
          query: `mutation Reverse($input: ReverseCommunityPointsInput!) {
          reverseCommunityPoints(input: $input) {
            id points reason userId actorId
          }
        }`,
          variables: {
            input: {
              entryId,
              reason: 'Source activity was invalidated by moderation.',
            },
          },
        })
        .expect(200),
    );
    expect(reversed.body).toMatchObject({
      data: {
        reverseCommunityPoints: {
          points: -10,
          userId: user.id,
          actorId: moderator.id,
          reason: 'Source activity was invalidated by moderation.',
        },
      },
    });

    const updatedRule = await measure('graphql.rule-update', () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set(settingsAdmin.headers())
        .send({
          query: `mutation Update($input: UpdateCommunityPointRuleInput!) {
          updateCommunityPointRule(input: $input) {
            key points dailyLimit enabled updatedById
          }
        }`,
          variables: {
            input: {
              key: 'reputation.positive',
              points: 12,
              dailyLimit: null,
              enabled: true,
            },
          },
        })
        .expect(200),
    );
    expect(updatedRule.body).toMatchObject({
      data: {
        updateCommunityPointRule: {
          key: 'reputation.positive',
          points: 12,
          dailyLimit: null,
          enabled: true,
          updatedById: settingsAdmin.userId,
        },
      },
    });

    const historyAfter = await history(user.id, user.accessToken);
    expect(historyAfter).toMatchObject({
      balance: 10,
      total: 2,
    });
    expect(
      (
        historyAfter.items as Array<{
          id: string;
          reversal: { actorId: string; reason: string } | null;
        }>
      ).find((item) => item.id === entryId)?.reversal,
    ).toEqual({
      actorId: moderator.id,
      reason: 'Source activity was invalidated by moderation.',
    });

    await expect(
      prisma.communityPointEntry.update({
        where: { id: entryId },
        data: { reason: 'Rewritten scoreboard history' },
      }),
    ).rejects.toThrow('community points ledger entries are immutable');

    await expect(
      consume({
        ...reputationEvent(
          reorderedUser.id,
          `event-reversal-first-${reorderedUser.id}`,
          `reversal-record-${reorderedUser.id}`,
        ),
        eventName: 'reputation.direct.reversed.v1',
        aggregateId: `reversal-record-${reorderedUser.id}`,
        payload: {
          reversesEntryId: `source-arrives-late-${reorderedUser.id}`,
        },
      }),
    ).resolves.toEqual({ status: 'AWARDED', entry: null });
    await expect(
      consume(
        reputationEvent(
          reorderedUser.id,
          `event-source-late-${reorderedUser.id}`,
          `source-arrives-late-${reorderedUser.id}`,
        ),
      ),
    ).resolves.toEqual({ status: 'IGNORED', entry: null });
    await expect(
      history(reorderedUser.id, reorderedUser.accessToken),
    ).resolves.toMatchObject({ balance: 0, total: 0 });
  });

  function consume(event: IntegrationEventJob) {
    return measure('consume', () => points.consume(event));
  }

  async function measure<T>(
    stage: string,
    work: () => PromiseLike<T>,
  ): Promise<T> {
    if (!tracing) return work();
    const started = performance.now();
    const ordinal = ++sequence;
    let status = 'fulfilled';
    try {
      return await work();
    } catch (error) {
      status = 'rejected';
      throw error;
    } finally {
      console.info(
        JSON.stringify({
          kind: 'dss.points.e2e.stage',
          ordinal,
          stage,
          status,
          durationMs: performance.now() - started,
          scenarioElapsedMs: scenarioStarted
            ? performance.now() - scenarioStarted
            : null,
        }),
      );
    }
  }

  function reputationEvent(
    userId: string,
    eventId: string,
    sourceId: string,
  ): IntegrationEventJob {
    return {
      eventId,
      eventName: 'reputation.direct.changed.v1',
      eventVersion: 1,
      category: 'integration',
      producer: 'dss.api.reputation',
      aggregateType: 'ReputationEntry',
      aggregateId: sourceId,
      actorId: userId,
      payload: { recipientId: userId, value: 1 },
      occurredAt: new Date().toISOString(),
    };
  }

  async function register(prefix: string): Promise<RegisteredUser> {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const username = `${prefix}-${suffix}`;
    const email = `${username}@dss.test`;
    const response = await measure(`register.${prefix}`, () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query: `mutation Register($input: RegisterInput!) {
          register(input: $input) {
            user { id email }
            tokens { accessToken }
          }
        }`,
          variables: {
            input: {
              email,
              username,
              displayName: prefix,
              password: 'dss-test-password',
            },
          },
        })
        .expect(200),
    );
    const result = response.body as {
      data: {
        register: {
          user: { id: string; email: string };
          tokens: { accessToken: string };
        };
      };
    };
    return {
      id: result.data.register.user.id,
      email: result.data.register.user.email,
      accessToken: result.data.register.tokens.accessToken,
    };
  }

  async function login(email: string): Promise<string> {
    const response = await measure('login', () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .send({
          query: `mutation Login($input: LoginInput!) {
          login(input: $input) { tokens { accessToken } }
        }`,
          variables: {
            input: { email, password: 'dss-test-password' },
          },
        })
        .expect(200),
    );
    return (
      response.body as {
        data: { login: { tokens: { accessToken: string } } };
      }
    ).data.login.tokens.accessToken;
  }

  async function history(userId: string, accessToken: string) {
    const response = await measure('graphql.history', () =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          query: `query History($userId: ID!) {
          communityPointsHistory(userId: $userId) {
            balance total
            items {
              id points reason sourceType
              reversal { actorId reason }
            }
          }
        }`,
          variables: { userId },
        })
        .expect(200),
    );
    return (
      response.body as {
        data: {
          communityPointsHistory: {
            balance: number;
            total: number;
            items: unknown[];
          };
        };
      }
    ).data.communityPointsHistory;
  }
});

/**
 * PostgreSQL keeps the scorebook in ink. Reversals use another line.
 */
