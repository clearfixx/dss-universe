/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.service.ts
 *
 * Purpose: Atomic lifecycle of administrative elevation (LOC-04E, Admin Session
 * Policy v1.0). PostgreSQL is the single source of truth.
 *
 * Fencing model (LOC-04E remediation):
 * • elevate reads a snapshot (session epoch, session state, authVersion) BEFORE
 *   the password check, with no database lock held during verification;
 * • the commit transaction locks the session row and re-validates the snapshot:
 *   a lock, revoke, logout or authority change that happened in between bumped
 *   the epoch or authVersion, so the pending attempt is refused;
 * • every activity update is fenced by the elevation id that authorised the
 *   operation, so a stale operation cannot extend a newer elevation;
 * • revocations go through AdminElevationRevocationService (same fencing).
 *
 * Secrets: passwords, tokens, hashes and CSRF material never reach audit
 * metadata or logs. Records hold ids, reasons and timestamps.
 */

import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  CURRENT_PASSWORD_VERIFIER,
  REQUEST_ACCESS_READER,
  type CurrentPasswordVerifier,
  type RequestAccessReader,
} from '@api/core/auth';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';

import {
  ADMIN_ELEVATION_CLOCK,
  ADMIN_ELEVATION_IDLE_TIMEOUT_MS,
  type AdminElevationClock,
} from './admin-elevation.clock';
import {
  AdminElevationError,
  type AdminElevationErrorCode,
} from './admin-elevation.errors';
import { isAdministrativeEligible } from './admin-access.policy';
import { maskIpAddress, summarizeUserAgent } from './admin-audit-privacy';
import {
  AdminElevationAttemptLimiter,
  type AttemptReservation,
} from './admin-elevation-attempt-limiter';
import { AdminElevationRevocationService } from './admin-elevation-revocation.service';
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

/** Identity of the elevation that authorised an operation (fencing token). */
export type AdminElevationRef = AdminElevationSubject & {
  elevationId: string;
};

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

type ElevateOutcome =
  | { kind: 'granted'; snapshot: AdminElevationSnapshot }
  | { kind: 'denied'; code: AdminElevationErrorCode; reason: string };

type Snapshot = { epoch: number; authVersion: number };

@Injectable()
export class AdminElevationService {
  private readonly logger = new Logger(AdminElevationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly limiter: AdminElevationAttemptLimiter,
    @Inject(CURRENT_PASSWORD_VERIFIER)
    private readonly passwords: CurrentPasswordVerifier,
    @Inject(REQUEST_ACCESS_READER)
    private readonly access: RequestAccessReader,
    private readonly revocation: AdminElevationRevocationService,
    @Inject(ADMIN_ELEVATION_CLOCK)
    private readonly clock: AdminElevationClock,
    @Inject(ADMIN_ELEVATION_IDLE_TIMEOUT_MS)
    private readonly idleTimeoutMs: number,
  ) {}

  /**
   * Confirms the current password and opens an elevation for this Session.id.
   * Concurrent or repeated elevations replace each other (REPLACED), so at most
   * one active elevation remains.
   */
  async elevate(
    subject: AdminElevationSubject,
    password: string,
    client: AdminElevationClient = {},
  ): Promise<AdminElevationSnapshot> {
    const reservation = await this.guardInfrastructure(() =>
      this.limiter.reserveAttempt(subject.userId),
    );
    if (!reservation) {
      await this.auditDenied(subject, 'RATE_LIMITED', client);
      throw new AdminElevationError('RATE_LIMITED');
    }

    // Snapshot before verification. No database lock is held during the
    // password check; the commit below re-validates the snapshot.
    const snapshot = await this.guardInfrastructure(() =>
      this.readSnapshot(subject),
    ).catch(async (failure: unknown) => {
      await this.releaseReservation(subject.userId, reservation);
      throw failure;
    });
    if (!snapshot) {
      await this.releaseReservation(subject.userId, reservation);
      await this.auditDenied(subject, 'MAIN_SESSION_INVALID', client);
      throw new AdminElevationError('UNAUTHENTICATED');
    }

    const confirmed = await this.guardInfrastructure(() =>
      this.passwords.verifyCurrentPassword(subject.userId, password),
    ).catch(async (failure: unknown) => {
      await this.releaseReservation(subject.userId, reservation);
      throw failure;
    });
    if (!confirmed) {
      // A failed attempt keeps its reservation and counts toward the limit.
      await this.auditDenied(subject, 'INVALID_PASSWORD', client);
      throw new AdminElevationError('INVALID_PASSWORD');
    }
    await this.guardInfrastructure(() =>
      this.limiter.confirmSuccess(subject.userId, reservation),
    );

    const access = await this.guardInfrastructure(() =>
      this.access.readForSubject(subject.userId),
    );
    const now = this.clock.now();
    const outcome = await this.guardInfrastructure(() =>
      this.commitElevation(subject, snapshot, access, client, now),
    );

    if (outcome.kind === 'granted') {
      return outcome.snapshot;
    }
    // Denials are audited outside the transaction so they are not rolled back.
    await this.auditDenied(subject, outcome.reason, client);
    throw new AdminElevationError(outcome.code);
  }

  /** Manual lock: removes the elevation and fences pending attempts. */
  async lock(
    subject: AdminElevationSubject,
    client: AdminElevationClient = {},
  ): Promise<AdminElevationSnapshot> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, subject.sessionId);
        const owned = await tx.session.findFirst({
          where: { id: subject.sessionId, userId: subject.userId },
          select: { id: true },
        });
        if (!owned) {
          return;
        }
        await this.revocation.revokeForSessions(
          tx,
          [subject.sessionId],
          'MANUAL_LOCK',
          now,
        );
        await this.audit.append(tx, {
          action: 'ADMIN_ELEVATION_LOCKED',
          actorType: 'USER',
          actorId: subject.userId,
          targetType: 'Session',
          targetId: subject.sessionId,
          result: 'SUCCESS',
          reason: 'MANUAL_LOCK',
          ...this.clientFields(client),
          occurredAt: now.toISOString(),
        });
      }),
    );
    return this.status(subject);
  }

  /** Read-only status. Never writes activity and never extends an elevation. */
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
          elevated: true,
          lockReason: null,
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
   * Guard check. Returns the fencing reference of the active elevation. A stale
   * elevation is ended atomically and audited once. Never updates activity.
   */
  async assertElevated(
    subject: AdminElevationSubject,
  ): Promise<AdminElevationRef> {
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
      return { ...subject, elevationId: row.id };
    }

    await this.endStale(subject, row.id, evaluation.reason, now);
    throw new AdminElevationError('ADMIN_ELEVATION_REQUIRED');
  }

  /**
   * Activity after a successful administrative operation. Fenced by the
   * elevation that authorised it: an operation can only extend that same
   * elevation, and lastActivityAt never moves backwards.
   */
  async recordActivity(ref: AdminElevationRef): Promise<void> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction(async (tx) => {
        await this.lockSession(tx, ref.sessionId);
        const session = await tx.session.findUnique({
          where: { id: ref.sessionId },
          select: { userId: true, revokedAt: true, expiresAt: true },
        });
        if (
          !session ||
          session.userId !== ref.userId ||
          session.revokedAt !== null ||
          session.expiresAt.getTime() <= now.getTime()
        ) {
          return;
        }
        const row = await tx.adminElevation.findFirst({
          where: {
            id: ref.elevationId,
            activeSessionId: ref.sessionId,
            userId: ref.userId,
            endedAt: null,
          },
          select: {
            authVersion: true,
            lastActivityAt: true,
            idleExpiresAt: true,
            absoluteExpiresAt: true,
          },
        });
        if (
          !row ||
          now.getTime() >= row.idleExpiresAt.getTime() ||
          now.getTime() >= row.absoluteExpiresAt.getTime() ||
          now.getTime() < row.lastActivityAt.getTime()
        ) {
          return;
        }
        const user = await tx.user.findUnique({
          where: { id: ref.userId },
          select: { status: true, authVersion: true },
        });
        if (
          !user ||
          user.status !== 'ACTIVE' ||
          user.authVersion !== row.authVersion
        ) {
          return;
        }
        await tx.adminElevation.updateMany({
          where: {
            id: ref.elevationId,
            activeSessionId: ref.sessionId,
            endedAt: null,
            lastActivityAt: { lte: now },
          },
          data: {
            lastActivityAt: now,
            idleExpiresAt: computeActivityIdleDeadline(
              now,
              this.idleTimeoutMs,
              row.absoluteExpiresAt,
            ),
          },
        });
      }),
    );
  }

  /** Audits a denied administrative operation (no secrets, no payload). */
  async recordDeniedOperation(
    subject: AdminElevationSubject,
    code: AdminElevationErrorCode,
    client: AdminElevationClient = {},
  ): Promise<void> {
    const now = this.clock.now();
    await this.guardInfrastructure(() =>
      this.prisma.transaction((tx) =>
        this.audit.append(tx, {
          action: 'ADMIN_OPERATION_DENIED',
          actorType: 'USER',
          actorId: subject.userId,
          targetType: 'Session',
          targetId: subject.sessionId,
          result: 'DENIED',
          reason: code,
          ...this.clientFields(client),
          occurredAt: now.toISOString(),
        }),
      ),
    );
  }

  private async commitElevation(
    subject: AdminElevationSubject,
    snapshot: Snapshot,
    access: { roles: readonly string[]; permissions: readonly string[] },
    client: AdminElevationClient,
    now: Date,
  ): Promise<ElevateOutcome> {
    const deadlines = computeInitialDeadlines(now, this.idleTimeoutMs);
    return this.prisma.transaction(async (tx): Promise<ElevateOutcome> => {
      await this.lockSession(tx, subject.sessionId);
      const current = await tx.session.findUnique({
        where: { id: subject.sessionId },
        select: {
          userId: true,
          revokedAt: true,
          expiresAt: true,
          adminElevationEpoch: true,
        },
      });
      const user = await tx.user.findUnique({
        where: { id: subject.userId },
        select: { status: true, authVersion: true },
      });
      if (
        !current ||
        current.userId !== subject.userId ||
        current.revokedAt !== null ||
        current.expiresAt.getTime() <= now.getTime() ||
        !user ||
        user.status !== 'ACTIVE' ||
        user.authVersion !== snapshot.authVersion
      ) {
        return {
          kind: 'denied',
          code: 'UNAUTHENTICATED',
          reason: 'MAIN_SESSION_CHANGED',
        };
      }
      if (current.adminElevationEpoch !== snapshot.epoch) {
        return {
          kind: 'denied',
          code: 'ADMIN_ELEVATION_REQUIRED',
          reason: 'SUPERSEDED',
        };
      }
      if (!isAdministrativeEligible(access.roles, access.permissions)) {
        return { kind: 'denied', code: 'FORBIDDEN', reason: 'NOT_ELIGIBLE' };
      }

      await tx.adminElevation.updateMany({
        where: { activeSessionId: subject.sessionId },
        data: { activeSessionId: null, endedAt: now, endReason: 'REPLACED' },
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
        kind: 'granted',
        snapshot: {
          elevated: true,
          lockReason: null,
          idleExpiresAt: deadlines.idleExpiresAt,
          absoluteExpiresAt: deadlines.absoluteExpiresAt,
        },
      };
    });
  }

  private async readSnapshot(
    subject: AdminElevationSubject,
  ): Promise<Snapshot | null> {
    const now = this.clock.now();
    const session = await this.prisma.session.findUnique({
      where: { id: subject.sessionId },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        adminElevationEpoch: true,
      },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: subject.userId },
      select: { status: true, authVersion: true },
    });
    if (
      !session ||
      session.userId !== subject.userId ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      !user ||
      user.status !== 'ACTIVE'
    ) {
      return null;
    }
    return {
      epoch: session.adminElevationEpoch,
      authVersion: user.authVersion,
    };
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
        const endReason = reason ?? 'AUTHORITY_CHANGED';
        const ended = await tx.adminElevation.updateMany({
          where: { id: elevationId, endedAt: null },
          data: { activeSessionId: null, endedAt: now, endReason },
        });
        if (ended.count > 0) {
          await this.audit.append(tx, {
            action: 'ADMIN_ELEVATION_ENDED',
            actorType: 'SYSTEM',
            actorId: subject.userId,
            targetType: 'AdminElevation',
            targetId: elevationId,
            result: 'SUCCESS',
            reason: endReason,
            occurredAt: now.toISOString(),
          });
        }
      }),
    );
  }

  private async auditDenied(
    subject: AdminElevationSubject,
    reason: string,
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

  private async releaseReservation(
    userId: string,
    reservation: AttemptReservation,
  ): Promise<void> {
    await this.guardInfrastructure(() =>
      this.limiter.releaseReservation(userId, reservation),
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

  /**
   * Client fields as observed by the server (req.ip and the raw User-Agent).
   * Values are length-limited for storage. Truncation is not masking; the
   * retention and access rules are in ADMIN_SESSION_BOUNDARY.md.
   */
  /**
   * Owner-only audit read (AS-08): administrative records, newest first. Raw
   * network fields are never returned, neither as columns nor inside metadata,
   * until the owner decides the IP and User-Agent masking policy.
   */
  async auditPage(
    page: number,
    limit: number,
  ): Promise<{
    items: AdminElevationAuditRecord[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
    const where = { action: { startsWith: 'ADMIN_' } };
    const [rows, total] = await this.guardInfrastructure(() =>
      this.prisma.$transaction([
        this.prisma.auditRecord.findMany({
          where,
          orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
          skip: (safePage - 1) * safeLimit,
          take: safeLimit,
          select: {
            id: true,
            action: true,
            actorId: true,
            targetId: true,
            reason: true,
            metadata: true,
            occurredAt: true,
          },
        }),
        this.prisma.auditRecord.count({ where }),
      ]),
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        actorId: row.actorId,
        targetId: row.targetId,
        reason: row.reason,
        metadata: withoutNetworkFields(row.metadata),
        occurredAt: row.occurredAt.toISOString(),
      })),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  private clientFields(client: AdminElevationClient): {
    ipAddress?: string;
    userAgent?: string;
  } {
    return {
      ipAddress: maskIpAddress(client.ipAddress) ?? undefined,
      userAgent: summarizeUserAgent(client.userAgent) ?? undefined,
    };
  }

  /** Infrastructure failures become SERVICE_UNAVAILABLE without leaking details. */
  private async guardInfrastructure<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (failure) {
      if (failure instanceof AdminElevationError) {
        throw failure;
      }
      const code = (failure as { code?: unknown }).code;
      this.logger.error(
        `Administrative elevation storage unavailable (${failure instanceof Error ? failure.name : 'unknown'}${typeof code === 'string' ? ' ' + code : ''})`,
      );
      throw new AdminElevationError('SERVICE_UNAVAILABLE');
    }
  }
}

export interface AdminElevationAuditRecord {
  id: string;
  action: string;
  actorId: string | null;
  targetId: string | null;
  reason: string | null;
  metadata: string | null;
  occurredAt: string;
}

const NETWORK_KEYS = new Set(['ipAddress', 'userAgent']);

/** Removes raw IP and User-Agent from audit metadata before it is read out. */
function withoutNetworkFields(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return JSON.stringify(value);
  }
  const kept = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      ([key]) => !NETWORK_KEYS.has(key),
    ),
  );
  return JSON.stringify(kept);
}
