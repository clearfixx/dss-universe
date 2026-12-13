/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.service.ts
 *
 * Purpose: Atomic lifecycle of administrative elevation (LOC-04E,
 * Admin Session Policy v1.0). PostgreSQL is the single source of truth.
 *
 * Concurrency model:
 * • every state transition locks the owning `sessions` row (SELECT ... FOR UPDATE),
 *   so elevate, lock, revoke and logout serialise per Session.id;
 * • activity updates are conditional UPDATEs that only touch an active row,
 *   so a stale request can never restore a locked, expired or revoked elevation;
 * • the partial unique index on `activeSessionId` enforces one active elevation
 *   per Session.id even if a transaction is bypassed.
 *
 * Secrets: passwords, tokens, hashes and CSRF material never reach audit
 * metadata or logs. Only ids, reasons and timestamps are recorded.
 */

import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  CURRENT_PASSWORD_VERIFIER,
  type CurrentPasswordVerifier,
} from '@api/core/auth';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';

import {
  ADMIN_ELEVATION_CLOCK,
  ADMIN_ELEVATION_IDLE_TIMEOUT_MS,
  type AdminElevationClock,
} from './admin-elevation.clock';
import { AdminElevationError } from './admin-elevation.errors';
import { AdminElevationAttemptLimiter } from './admin-elevation-attempt-limiter';
import {
  computeActivityIdleDeadline,
  computeInitialDeadlines,
  evaluateElevation,
  type AdminElevationEndReason,
} from './admin-elevation.policy';

export type AdminElevationLockReason =
  | 'MANUAL'
  | 'IDLE'
  | 'ABSOLUTE'
  | 'SESSION_REVOKED'
  | 'AUTHORITY_CHANGED';

export type AdminElevationSnapshot = {
  elevated: boolean;
  lockReason: AdminElevationLockReason | null;
  idleExpiresAt: Date | null;
  absoluteExpiresAt: Date | null;
};

export type AdminElevationClient = {
  ipAddress?: string;
  userAgent?: string;
};

export type AdminElevationSubject = {
  userId: string;
  sessionId: string;
};

const CLIENT_LIMIT = 64;
const USER_AGENT_LIMIT = 256;

const LOCK_REASON_BY_END: Record<
  AdminElevationEndReason,
  AdminElevationLockReason | null
> = {
  MANUAL_LOCK: 'MANUAL',
  IDLE_TIMEOUT: 'IDLE',
  ABSOLUTE_TIMEOUT: 'ABSOLUTE',
  SESSION_REVOKED: 'SESSION_REVOKED',
  AUTHORITY_CHANGED: 'AUTHORITY_CHANGED',
  REPLACED: null,
};

const ELEVATED_SNAPSHOT_FIELDS = {
  elevated: true,
  lockReason: null,
} as const;

@Injectable()
export class AdminElevationService {
  private readonly logger = new Logger(AdminElevationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly limiter: AdminElevationAttemptLimiter,
    @Inject(CURRENT_PASSWORD_VERIFIER)
    private readonly passwords: CurrentPasswordVerifier,
    @Inject(ADMIN_ELEVATION_CLOCK)
    private readonly clock: AdminElevationClock,
    @Inject(ADMIN_ELEVATION_IDLE_TIMEOUT_MS)
    private readonly idleTimeoutMs: number,
  ) {}

  /**
   * Confirms the current password and opens an elevation for this Session.id.
   * A concurrent or repeated elevation replaces the previous one (REPLACED),
   * so at most one active elevation remains.
   */
  async elevate(
    subject: AdminElevationSubject,
    password: string,
    client: AdminElevationClient = {},
  ): Promise<AdminElevationSnapshot> {
    const admitted = await this.guardInfrastructure(() =>
      this.limiter.reserveAttempt(subject.userId),
    );
    if (!admitted) {
      await this.auditDenied(subject, 'RATE_LIMITED', client);
      throw new AdminElevationError('RATE_LIMITED');
    }

    await this.guardInfrastructure(() =>
      this.verifyPassword(subject.userId, password, subject, client),
    );
    await this.guardInfrastructure(() => this.limiter.clear(subject.userId));

    const now = this.clock.now();
    const deadlines = computeInitialDeadlines(now, this.idleTimeoutMs);

    return this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, subject.sessionId);
        await this.requireLiveSession(tx, subject, now);

        await tx.adminElevation.updateMany({
          where: { activeSessionId: subject.sessionId },
          data: {
            activeSessionId: null,
            endedAt: now,
            endReason: 'REPLACED',
          },
        });

        const user = await tx.user.findUniqueOrThrow({
          where: { id: subject.userId },
          select: { authVersion: true },
        });

        const created = await tx.adminElevation.create({
          data: {
            userId: subject.userId,
            sessionId: subject.sessionId,
            activeSessionId: subject.sessionId,
            authVersion: user.authVersion,
            elevatedAt: now,
            lastActivityAt: now,
            idleExpiresAt: deadlines.idleExpiresAt,
            absoluteExpiresAt: deadlines.absoluteExpiresAt,
          },
          select: { id: true },
        });

        await this.audit.append(tx, {
          action: 'ADMIN_ELEVATION_GRANTED',
          actorType: 'USER',
          actorId: subject.userId,
          targetType: 'AdminElevation',
          targetId: created.id,
          result: 'SUCCESS',
          ...this.clientFields(client),
          occurredAt: now.toISOString(),
        });

        return {
          elevated: true,
          lockReason: null,
          idleExpiresAt: deadlines.idleExpiresAt,
          absoluteExpiresAt: deadlines.absoluteExpiresAt,
        };
      }),
    );
  }

  /** Manual lock. Removes the elevation without logging the site session out. */
  async lock(
    subject: AdminElevationSubject,
    client: AdminElevationClient = {},
  ): Promise<AdminElevationSnapshot> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, subject.sessionId);
        const ended = await tx.adminElevation.updateMany({
          where: { activeSessionId: subject.sessionId, userId: subject.userId },
          data: {
            activeSessionId: null,
            endedAt: now,
            endReason: 'MANUAL_LOCK',
          },
        });
        if (ended.count > 0) {
          await this.audit.append(tx, {
            action: 'ADMIN_ELEVATION_LOCKED',
            actorType: 'USER',
            actorId: subject.userId,
            targetType: 'AdminElevation',
            targetId: subject.sessionId,
            result: 'SUCCESS',
            reason: 'MANUAL_LOCK',
            ...this.clientFields(client),
            occurredAt: now.toISOString(),
          });
        }
      }),
    );
    return this.status(subject);
  }

  /**
   * Read-only status. Never writes activity and never extends an elevation,
   * so polling, presence and status queries cannot keep it alive (AS-03).
   */
  async status(
    subject: AdminElevationSubject,
  ): Promise<AdminElevationSnapshot> {
    const now = this.clock.now();
    const row = await this.guardInfrastructure(() =>
      this.prisma.adminElevation.findFirst({
        where: { activeSessionId: subject.sessionId, userId: subject.userId },
        include: {
          session: { select: { revokedAt: true } },
          user: { select: { status: true, authVersion: true } },
        },
      }),
    );

    if (row) {
      const evaluation = evaluateElevation(
        {
          endedAt: row.endedAt,
          idleExpiresAt: row.idleExpiresAt,
          absoluteExpiresAt: row.absoluteExpiresAt,
          elevationAuthVersion: row.authVersion,
          sessionRevokedAt: row.session.revokedAt,
          userStatus: row.user.status,
          userAuthVersion: row.user.authVersion,
        },
        now,
      );
      if (evaluation.state === 'ACTIVE') {
        return {
          ...ELEVATED_SNAPSHOT_FIELDS,
          idleExpiresAt: row.idleExpiresAt,
          absoluteExpiresAt: row.absoluteExpiresAt,
        };
      }
      return this.endedSnapshot(evaluation.reason);
    }

    const lastEnded = await this.guardInfrastructure(() =>
      this.prisma.adminElevation.findFirst({
        where: {
          sessionId: subject.sessionId,
          userId: subject.userId,
          endedAt: { not: null },
        },
        orderBy: { endedAt: 'desc' },
        select: { endReason: true },
      }),
    );
    return this.endedSnapshot(lastEnded?.endReason ?? null);
  }

  /**
   * Guard check. Ends a stale elevation atomically and audits it once, but
   * never updates lastActivityAt. Throws ADMIN_ELEVATION_REQUIRED when the
   * elevation is missing, locked, expired, revoked or out of date.
   */
  async assertElevated(subject: AdminElevationSubject): Promise<void> {
    const now = this.clock.now();
    const row = await this.guardInfrastructure(() =>
      this.prisma.adminElevation.findFirst({
        where: { activeSessionId: subject.sessionId, userId: subject.userId },
        include: {
          session: { select: { revokedAt: true } },
          user: { select: { status: true, authVersion: true } },
        },
      }),
    );
    if (!row) {
      throw new AdminElevationError('ADMIN_ELEVATION_REQUIRED');
    }

    const evaluation = evaluateElevation(
      {
        endedAt: row.endedAt,
        idleExpiresAt: row.idleExpiresAt,
        absoluteExpiresAt: row.absoluteExpiresAt,
        elevationAuthVersion: row.authVersion,
        sessionRevokedAt: row.session.revokedAt,
        userStatus: row.user.status,
        userAuthVersion: row.user.authVersion,
      },
      now,
    );
    if (evaluation.state === 'ACTIVE') {
      return;
    }

    await this.endStale(subject, row.id, evaluation.reason, now);
    throw new AdminElevationError('ADMIN_ELEVATION_REQUIRED');
  }

  /**
   * Activity after a successful administrative operation. The update is
   * conditional: it cannot revive a locked, expired or revoked elevation, and
   * the idle deadline is capped by the absolute deadline.
   */
  async recordActivity(subject: AdminElevationSubject): Promise<void> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, subject.sessionId);
        const current = await tx.adminElevation.findFirst({
          where: {
            activeSessionId: subject.sessionId,
            userId: subject.userId,
            endedAt: null,
          },
          select: { id: true, absoluteExpiresAt: true, idleExpiresAt: true },
        });
        if (!current) {
          return;
        }
        if (
          now.getTime() >= current.idleExpiresAt.getTime() ||
          now.getTime() >= current.absoluteExpiresAt.getTime()
        ) {
          return;
        }
        await tx.adminElevation.updateMany({
          where: {
            id: current.id,
            endedAt: null,
            idleExpiresAt: { gt: now },
            absoluteExpiresAt: { gt: now },
          },
          data: {
            lastActivityAt: now,
            idleExpiresAt: computeActivityIdleDeadline(
              now,
              this.idleTimeoutMs,
              current.absoluteExpiresAt,
            ),
          },
        });
      }),
    );
  }

  /** Ends every active elevation of a session (logout, revocation, ban). */
  async revokeForSession(
    sessionId: string,
    reason: AdminElevationEndReason,
  ): Promise<void> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, sessionId);
        await tx.adminElevation.updateMany({
          where: { activeSessionId: sessionId },
          data: { activeSessionId: null, endedAt: now, endReason: reason },
        });
      }),
    );
  }

  private async verifyPassword(
    userId: string,
    password: string,
    subject: AdminElevationSubject,
    client: AdminElevationClient,
  ): Promise<void> {
    const confirmed = await this.passwords.verifyCurrentPassword(
      userId,
      password,
    );
    if (!confirmed) {
      await this.auditDenied(subject, 'INVALID_PASSWORD', client);
      throw new AdminElevationError('INVALID_PASSWORD');
    }
  }

  private async requireLiveSession(
    tx: TransactionClient,
    subject: AdminElevationSubject,
    now: Date,
  ): Promise<void> {
    const session = await tx.session.findUnique({
      where: { id: subject.sessionId },
      select: { userId: true, revokedAt: true, expiresAt: true },
    });
    const user = await tx.user.findUnique({
      where: { id: subject.userId },
      select: { status: true },
    });
    if (
      !session ||
      session.userId !== subject.userId ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      !user ||
      user.status !== 'ACTIVE'
    ) {
      throw new AdminElevationError('UNAUTHENTICATED');
    }
  }

  private async endStale(
    subject: AdminElevationSubject,
    elevationId: string,
    reason: AdminElevationEndReason | null,
    now: Date,
  ): Promise<void> {
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, subject.sessionId);
        const ended = await tx.adminElevation.updateMany({
          where: { id: elevationId, endedAt: null },
          data: {
            activeSessionId: null,
            endedAt: now,
            endReason: reason ?? 'AUTHORITY_CHANGED',
          },
        });
        if (ended.count > 0) {
          await this.audit.append(tx, {
            action: 'ADMIN_ELEVATION_ENDED',
            actorType: 'SYSTEM',
            actorId: subject.userId,
            targetType: 'AdminElevation',
            targetId: elevationId,
            result: 'SUCCESS',
            reason: reason ?? 'AUTHORITY_CHANGED',
            occurredAt: now.toISOString(),
          });
        }
      }),
    );
  }

  private async auditDenied(
    subject: AdminElevationSubject,
    reason: 'INVALID_PASSWORD' | 'RATE_LIMITED',
    client: AdminElevationClient,
  ): Promise<void> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction((tx) =>
        this.audit.append(tx, {
          action: 'ADMIN_ELEVATION_DENIED',
          actorType: 'USER',
          actorId: subject.userId,
          targetType: 'Session',
          targetId: subject.sessionId,
          result: 'DENIED',
          reason,
          ...this.clientFields(client),
          occurredAt: now.toISOString(),
        }),
      ),
    );
  }

  private async lockSession(
    tx: TransactionClient,
    sessionId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "sessions" WHERE "id" = ${sessionId} FOR UPDATE`;
  }

  private endedSnapshot(
    reason: AdminElevationEndReason | null,
  ): AdminElevationSnapshot {
    return {
      elevated: false,
      lockReason: reason ? LOCK_REASON_BY_END[reason] : null,
      idleExpiresAt: null,
      absoluteExpiresAt: null,
    };
  }

  private clientFields(client: AdminElevationClient): {
    ipAddress?: string;
    userAgent?: string;
  } {
    return {
      ipAddress: client.ipAddress?.slice(0, CLIENT_LIMIT),
      userAgent: client.userAgent?.slice(0, USER_AGENT_LIMIT),
    };
  }

  /**
   * Maps unexpected infrastructure failures to SERVICE_UNAVAILABLE. Domain
   * errors pass through. The main session is never revoked here.
   */
  private async guardInfrastructure<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (failure) {
      if (failure instanceof AdminElevationError) {
        throw failure;
      }
      // Log the error class and code only: messages may carry query data.
      const code = (failure as { code?: unknown }).code;
      this.logger.error(
        `Administrative elevation storage unavailable (${failure instanceof Error ? failure.name : 'unknown'}${typeof code === 'string' ? ' ' + code : ''})`,
      );
      throw new AdminElevationError('SERVICE_UNAVAILABLE');
    }
  }
}
