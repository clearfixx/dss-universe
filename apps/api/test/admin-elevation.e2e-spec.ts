/**
 * LOC-04E integration tests for the administrative elevation lifecycle.
 *
 * Runs against a real PostgreSQL database (DATABASE_URL) and a real Redis
 * (ADMIN_ELEVATION_TEST_REDIS_PORT, else REDIS_PORT, default 6390). Time is controlled through
 * an injected clock, so idle and absolute boundaries are exact.
 */
import { randomUUID } from 'crypto';

import IORedis from 'ioredis';
import { PrismaPg } from '@prisma/adapter-pg';

import { AuditRedactionService } from '@api/core/audit/services/audit-redaction.service';
import { AuditWriterService } from '@api/core/audit/services/audit-writer.service';
import { PrismaService } from '@api/core/database';
import { AdminElevationAttemptLimiter } from '@api/core/admin-elevation/admin-elevation-attempt-limiter';
import { AdminElevationService } from '@api/core/admin-elevation/admin-elevation.service';
import { AdminElevationError } from '@api/core/admin-elevation/admin-elevation.errors';
import {
  ADMIN_ELEVATION_ATTEMPT_LIMIT,
  computeInitialDeadlines,
} from '@api/core/admin-elevation/admin-elevation.policy';
import { AdminElevationRevocationService } from '@api/core/admin-elevation/admin-elevation-revocation.service';
import { Permission } from '@api/core/authorization/enums/permission.registry';

const IDLE_MS = 15 * 60 * 1000;
const MINUTE = 60 * 1000;
const CORRECT = 'correct-test-password';

type Clock = { current: Date; now(): Date };

function makeClock(start: Date): Clock {
  const clock: Clock = {
    current: start,
    now: () => new Date(clock.current.getTime()),
  };
  return clock;
}

describe('AdminElevation lifecycle (integration, real DB and Redis)', () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must point to the isolated test database.');
  }

  let prisma: PrismaService;
  let redis: IORedis;
  let audit: AuditWriterService;
  let clock: Clock;
  let passwordOk: boolean;
  let verifierCalls: number;
  const T0 = new Date('2026-12-13T09:00:00.000Z');
  const createdUserIds: string[] = [];

  const verifier = {
    verifyCurrentPassword: (_userId: string, password: string) => {
      verifierCalls += 1;
      return Promise.resolve(password === CORRECT && passwordOk);
    },
  };

  function buildService(
    overrides: {
      limiter?: AdminElevationAttemptLimiter;
      verifier?: {
        verifyCurrentPassword: (u: string, p: string) => Promise<boolean>;
      };
    } = {},
  ): AdminElevationService {
    const limiter =
      overrides.limiter ?? new AdminElevationAttemptLimiter(redis);
    const access = {
      readForSubject: () =>
        Promise.resolve({
          roles: ['admin'],
          permissions: [Permission.AdminCommandDeckAccess],
        }),
    };
    return new AdminElevationService(
      prisma,
      audit,
      limiter,
      overrides.verifier ?? verifier,
      access,
      new AdminElevationRevocationService(audit),
      clock,
      IDLE_MS,
    );
  }

  async function createUserSession(): Promise<{
    userId: string;
    sessionId: string;
  }> {
    const id = randomUUID();
    const user = await prisma.user.create({
      data: {
        email: `elev-${id}@example.test`,
        username: `elev-${id.slice(0, 18)}`,
        passwordHash: 'not-used-by-stubbed-verifier',
      },
      select: { id: true },
    });
    createdUserIds.push(user.id);
    const session = await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: `hash-${id}`,
        expiresAt: new Date(clock.current.getTime() + 30 * 24 * 3600 * 1000),
      },
      select: { id: true },
    });
    return { userId: user.id, sessionId: session.id };
  }

  async function activeCount(sessionId: string): Promise<number> {
    return prisma.adminElevation.count({
      where: { activeSessionId: sessionId },
    });
  }

  beforeAll(() => {
    prisma = new PrismaService({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
      log: ['error'],
    } as never);
    redis = new IORedis({
      host: '127.0.0.1',
      port: Number(
        process.env.ADMIN_ELEVATION_TEST_REDIS_PORT ??
          process.env.REDIS_PORT ??
          6390,
      ),
      lazyConnect: false,
      maxRetriesPerRequest: 1,
    });
    audit = new AuditWriterService(new AuditRedactionService());
    clock = makeClock(T0);
  });

  beforeEach(() => {
    clock.current = T0;
    passwordOk = true;
    verifierCalls = 0;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await redis.quit();
    await prisma.$disconnect();
  });

  it('grants an elevation with the correct password and audits it without secrets', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();

    const snapshot = await service.elevate({ userId, sessionId }, CORRECT, {
      userAgent: 'jest',
    });

    expect(snapshot.elevated).toBe(true);
    expect(snapshot.idleExpiresAt?.getTime()).toBe(T0.getTime() + IDLE_MS);
    await expect(activeCount(sessionId)).resolves.toBe(1);

    const record = await prisma.auditRecord.findFirst({
      where: { action: 'ADMIN_ELEVATION_GRANTED', actorId: userId },
    });
    expect(record).not.toBeNull();
    expect(JSON.stringify(record)).not.toContain(CORRECT);
  });

  it('rejects a wrong password with INVALID_PASSWORD and audits the denial', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();

    await expect(
      service.elevate({ userId, sessionId }, 'wrong-password'),
    ).rejects.toMatchObject({ code: 'INVALID_PASSWORD' });

    const status = await service.status({ userId, sessionId });
    expect(status.elevated).toBe(false);
    const denied = await prisma.auditRecord.findFirst({
      where: { action: 'ADMIN_ELEVATION_DENIED', actorId: userId },
    });
    expect(denied?.reason).toBe('INVALID_PASSWORD');
  });

  it('limits attempts per user across several main sessions (AS-04)', async () => {
    const first = await createUserSession();
    const service = buildService();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        service.elevate(
          { userId: first.userId, sessionId: first.sessionId },
          'bad',
        ),
      ).rejects.toMatchObject({ code: 'INVALID_PASSWORD' });
    }

    // A new tab or a second main session of the same user shares the counter.
    const secondSession = await prisma.session.create({
      data: {
        userId: first.userId,
        tokenHash: `hash-${randomUUID()}`,
        expiresAt: new Date(T0.getTime() + 24 * 3600 * 1000),
      },
      select: { id: true },
    });
    await expect(
      service.elevate(
        { userId: first.userId, sessionId: secondSession.id },
        CORRECT,
      ),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(verifierCalls).toBe(5);
  });

  it('keeps exactly one active elevation under concurrent elevate requests', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();

    const results = await Promise.allSettled([
      service.elevate({ userId, sessionId }, CORRECT),
      service.elevate({ userId, sessionId }, CORRECT),
      service.elevate({ userId, sessionId }, CORRECT),
      service.elevate({ userId, sessionId }, CORRECT),
    ]);

    expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
    await expect(activeCount(sessionId)).resolves.toBe(1);
  });

  it('never leaves two active rows when elevate and lock race', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    const staleRef = await service.assertElevated({ userId, sessionId });
    await Promise.allSettled([
      service.elevate({ userId, sessionId }, CORRECT),
      service.lock({ userId, sessionId }),
      service.recordActivity(staleRef),
    ]);

    const count = await activeCount(sessionId);
    expect(count).toBeLessThanOrEqual(1);
    const status = await service.status({ userId, sessionId });
    expect(status.elevated).toBe(count === 1);
  });

  it('manual lock removes the elevation without revoking the main session', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    const locked = await service.lock({ userId, sessionId });
    expect(locked).toMatchObject({ elevated: false, lockReason: 'MANUAL' });

    const session = await prisma.session.findUniqueOrThrow({
      where: { id: sessionId },
      select: { revokedAt: true },
    });
    expect(session.revokedAt).toBeNull();
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
  });

  it('does not let a stale activity restore a locked elevation', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);
    const liveRef = await service.assertElevated({ userId, sessionId });
    await service.lock({ userId, sessionId });

    await service.recordActivity(liveRef);

    const status = await service.status({ userId, sessionId });
    expect(status.elevated).toBe(false);
  });

  it('expires exactly at the idle boundary and reports IDLE', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    clock.current = new Date(T0.getTime() + IDLE_MS - 1);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).resolves.toHaveProperty('elevationId');

    clock.current = new Date(T0.getTime() + IDLE_MS);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
    await expect(service.status({ userId, sessionId })).resolves.toMatchObject({
      elevated: false,
      lockReason: 'IDLE',
    });
  });

  it('does not extend the elevation from status queries (AS-03)', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    clock.current = new Date(T0.getTime() + IDLE_MS - MINUTE);
    await service.status({ userId, sessionId });
    await service.status({ userId, sessionId });

    clock.current = new Date(T0.getTime() + IDLE_MS);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
  });

  it('extends the idle window only through recorded administrative activity', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    clock.current = new Date(T0.getTime() + IDLE_MS - MINUTE);
    await service.recordActivity(
      await service.assertElevated({ userId, sessionId }),
    );

    clock.current = new Date(T0.getTime() + IDLE_MS + MINUTE);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).resolves.toHaveProperty('elevationId');
  });

  it('enforces the 8-hour absolute deadline even with continuous activity (AS-02)', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    const absoluteMs = 8 * 60 * MINUTE;
    for (let t = 14 * MINUTE; t < absoluteMs; t += 14 * MINUTE) {
      clock.current = new Date(T0.getTime() + t);
      await service.recordActivity(
        await service.assertElevated({ userId, sessionId }),
      );
    }

    clock.current = new Date(T0.getTime() + absoluteMs);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
    await expect(service.status({ userId, sessionId })).resolves.toMatchObject({
      lockReason: 'ABSOLUTE',
    });
  });

  it('ends the elevation when the main session is revoked (logout)', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    await prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: T0 },
    });

    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
    await expect(service.status({ userId, sessionId })).resolves.toMatchObject({
      lockReason: 'SESSION_REVOKED',
    });
  });

  it('ends the elevation when the authority version changes', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);

    await prisma.user.update({
      where: { id: userId },
      data: { authVersion: { increment: 1 } },
    });

    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toMatchObject({ code: 'ADMIN_ELEVATION_REQUIRED' });
    await expect(service.status({ userId, sessionId })).resolves.toMatchObject({
      lockReason: 'AUTHORITY_CHANGED',
    });
  });

  it('refuses to elevate on a revoked session as UNAUTHENTICATED', async () => {
    const { userId, sessionId } = await createUserSession();
    await prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: T0 },
    });
    const service = buildService();

    await expect(
      service.elevate({ userId, sessionId }, CORRECT),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('reports SERVICE_UNAVAILABLE without revoking the valid main session', async () => {
    const { userId, sessionId } = await createUserSession();
    const brokenLimiter = {
      reserveAttempt: jest.fn().mockRejectedValue(new Error('redis down')),
      releaseReservation: jest.fn(),
      confirmSuccess: jest.fn(),
    } as unknown as AdminElevationAttemptLimiter;
    const service = buildService({ limiter: brokenLimiter });

    await expect(
      service.elevate({ userId, sessionId }, CORRECT),
    ).rejects.toBeInstanceOf(AdminElevationError);
    await expect(
      service.elevate({ userId, sessionId }, CORRECT),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });

    const session = await prisma.session.findUniqueOrThrow({
      where: { id: sessionId },
      select: { revokedAt: true },
    });
    expect(session.revokedAt).toBeNull();
  });

  it('fences a pending elevation when a lock lands during password verification', async () => {
    const { userId, sessionId } = await createUserSession();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const gatedVerifier = {
      verifyCurrentPassword: async (_userId: string, password: string) => {
        verifierCalls += 1;
        await gate;
        return password === CORRECT && passwordOk;
      },
    };
    const service = buildService({ verifier: gatedVerifier });

    const pending = service.elevate({ userId, sessionId }, CORRECT);
    await service.lock({ userId, sessionId });
    release();

    await expect(pending).rejects.toBeInstanceOf(AdminElevationError);
    expect(await activeCount(sessionId)).toBe(0);
  });

  it('does not let an old elevation reference extend a newer elevation', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);
    const oldRef = await service.assertElevated({ userId, sessionId });
    await service.lock({ userId, sessionId });

    clock.current = new Date(T0.getTime() + 5 * MINUTE);
    await service.elevate({ userId, sessionId }, CORRECT);
    const before = await service.status({ userId, sessionId });

    await service.recordActivity(oldRef);

    const after = await service.status({ userId, sessionId });
    expect(after.idleExpiresAt?.getTime()).toBe(
      before.idleExpiresAt?.getTime(),
    );
  });

  describe('attempt limiter on real Redis (AS-04)', () => {
    const LIMIT = ADMIN_ELEVATION_ATTEMPT_LIMIT;
    const attemptsKey = (userId: string) =>
      `dss:admin-elevation:attempts:${userId}`;
    const windowKey = (userId: string) =>
      `dss:admin-elevation:window:${userId}`;
    const lockKey = (userId: string) => `dss:admin-elevation:locked:${userId}`;

    /** Simulates the window expiring by TTL, without waiting for it. */
    const expireWindow = (userId: string) =>
      redis.del(attemptsKey(userId), windowKey(userId));

    it('admits exactly the limit under concurrent failures', async () => {
      const { userId } = await createUserSession();
      const limiter = new AdminElevationAttemptLimiter(redis);

      const results = await Promise.all(
        Array.from({ length: LIMIT + 3 }, () => limiter.reserveAttempt(userId)),
      );

      expect(results.filter((token) => token !== null)).toHaveLength(LIMIT);
      expect(results.filter((token) => token === null)).toHaveLength(3);
      expect(await lockExists(userId)).toBe(true);
    });

    it('keeps a lock created by concurrent failures when a success releases', async () => {
      const { userId } = await createUserSession();
      const limiter = new AdminElevationAttemptLimiter(redis);
      const tokens: string[] = [];
      for (let attempt = 0; attempt < LIMIT + 1; attempt += 1) {
        const token = await limiter.reserveAttempt(userId);
        if (token) tokens.push(token);
      }
      expect(tokens).toHaveLength(LIMIT);
      expect(await lockExists(userId)).toBe(true);

      // A success that raced with the failure which created the lock must
      // not remove the lock.
      await limiter.confirmSuccess(userId, tokens[0]);
      await expect(limiter.reserveAttempt(userId)).resolves.toBeNull();
    });

    it('ignores a late release from an expired window', async () => {
      const { userId } = await createUserSession();
      const limiter = new AdminElevationAttemptLimiter(redis);
      const oldToken = await limiter.reserveAttempt(userId);
      expect(oldToken).not.toBeNull();

      // The old window expires while its password check is still running.
      await expireWindow(userId);
      const newToken = await limiter.reserveAttempt(userId);
      expect(newToken).not.toBeNull();
      expect(newToken).not.toBe(oldToken);

      // The late release of the old reservation must not decrement the new
      // window: it counts 1 now, so LIMIT - 1 more attempts are admitted.
      await limiter.confirmSuccess(userId, oldToken!);
      expect(await redis.get(attemptsKey(userId))).toBe('1');
      for (let attempt = 0; attempt < LIMIT - 1; attempt += 1) {
        await expect(limiter.reserveAttempt(userId)).resolves.not.toBeNull();
      }
      await expect(limiter.reserveAttempt(userId)).resolves.toBeNull();
    });

    it('starts a fresh window after expiry, unless a lock is still active', async () => {
      const { userId } = await createUserSession();
      const limiter = new AdminElevationAttemptLimiter(redis);
      for (let attempt = 0; attempt < LIMIT + 1; attempt += 1) {
        await limiter.reserveAttempt(userId);
      }
      // Counter expired but the lock is still active: attempts stay denied.
      await redis.del(attemptsKey(userId), windowKey(userId));
      await expect(limiter.reserveAttempt(userId)).resolves.toBeNull();

      // Lock expired too: a new window admits attempts again.
      await redis.del(lockKey(userId));
      await expect(limiter.reserveAttempt(userId)).resolves.not.toBeNull();
    });

    it('does not let a release remove the lock or create a counter', async () => {
      const { userId } = await createUserSession();
      const limiter = new AdminElevationAttemptLimiter(redis);
      await limiter.confirmSuccess(userId, 'never-issued');
      expect(await redis.get(attemptsKey(userId))).toBeNull();
      expect(await lockExists(userId)).toBe(false);
    });

    async function lockExists(userId: string): Promise<boolean> {
      return (await redis.exists(lockKey(userId))) === 1;
    }
  });

  it('ends elevations of every session of a user on authority change, with one audit row each', async () => {
    const { userId, sessionId } = await createUserSession();
    const service = buildService();
    await service.elevate({ userId, sessionId }, CORRECT);
    const revocation = new AdminElevationRevocationService(audit);

    const ended = await prisma.$transaction((tx) =>
      revocation.revokeForUser(tx, userId, 'AUTHORITY_CHANGED', clock.now()),
    );
    expect(ended).toBe(1);
    await expect(
      service.assertElevated({ userId, sessionId }),
    ).rejects.toBeInstanceOf(AdminElevationError);

    const rows = await prisma.adminElevation.findMany({
      where: { userId, endReason: 'AUTHORITY_CHANGED' },
      select: { id: true },
    });
    expect(rows).toHaveLength(1);
    const auditRows = await prisma.auditRecord.count({
      where: { action: 'ADMIN_ELEVATION_ENDED', targetId: rows[0].id },
    });
    expect(auditRows).toBe(1);
  });

  it('rejects inconsistent elevation rows at the database level (CHECK invariants)', async () => {
    const { userId, sessionId } = await createUserSession();
    const now = clock.now();
    const base = {
      userId,
      sessionId,
      authVersion: 0,
      elevatedAt: now,
      lastActivityAt: now,
      idleExpiresAt: new Date(now.getTime() + IDLE_MS),
      absoluteExpiresAt: new Date(now.getTime() + 8 * 60 * MINUTE),
    };
    // Active row bound to a different session than its owner session.
    await expect(
      prisma.adminElevation.create({
        data: { ...base, activeSessionId: randomUUID() },
      }),
    ).rejects.toThrow();
    // Active row that already carries an end marker.
    await expect(
      prisma.adminElevation.create({
        data: {
          ...base,
          activeSessionId: sessionId,
          endedAt: now,
          endReason: 'MANUAL_LOCK',
        },
      }),
    ).rejects.toThrow();
    // Ended row without a reason.
    await expect(
      prisma.adminElevation.create({
        data: { ...base, endedAt: now },
      }),
    ).rejects.toThrow();
    // Timestamps out of order.
    await expect(
      prisma.adminElevation.create({
        data: {
          ...base,
          activeSessionId: sessionId,
          idleExpiresAt: new Date(now.getTime() - MINUTE),
        },
      }),
    ).rejects.toThrow();
  });

  it('computes the same initial deadlines the service stores', () => {
    const deadlines = computeInitialDeadlines(T0, IDLE_MS);
    expect(deadlines.idleExpiresAt.getTime() - T0.getTime()).toBe(IDLE_MS);
    expect(deadlines.absoluteExpiresAt.getTime() - T0.getTime()).toBe(
      8 * 60 * MINUTE,
    );
  });
});
