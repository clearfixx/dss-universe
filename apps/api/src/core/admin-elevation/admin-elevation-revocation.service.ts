/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-revocation.service.ts
 *
 * Purpose: The single place that ends administrative elevations when the main
 * session or its authority changes (logout, revoke, ban, credential change,
 * password reset, two-factor change, manual lock).
 *
 * Fencing: every call locks the affected sessions rows in id order and bumps
 * `Session.adminElevationEpoch`. A pending elevation attempt compares the epoch
 * it read before password verification with the epoch under lock, so it cannot
 * complete after a revocation or lock. Ending is idempotent: an elevation is
 * audited only by the update that actually ended it.
 *
 * Must run inside the caller's transaction (`tx`), so the revocation and the
 * authority change commit together.
 */

import { Injectable } from '@nestjs/common';

import { AuditWriterService } from '@api/core/audit';
import type { TransactionClient } from '@api/core/database';

import type { AdminElevationEndReason } from './admin-elevation.policy';

@Injectable()
export class AdminElevationRevocationService {
  constructor(private readonly audit: AuditWriterService) {}

  /**
   * Fences and ends elevations of the given sessions.
   * Returns the number of active elevations that were ended.
   */
  async revokeForSessions(
    tx: TransactionClient,
    sessionIds: readonly string[],
    reason: AdminElevationEndReason,
    now: Date,
  ): Promise<number> {
    if (sessionIds.length === 0) {
      return 0;
    }
    const ordered = [...new Set(sessionIds)].sort();

    // Lock in id order to avoid deadlocks between concurrent revocations.
    for (const sessionId of ordered) {
      await tx.$queryRaw`SELECT "id" FROM "sessions" WHERE "id" = ${sessionId} FOR UPDATE`;
    }
    await tx.session.updateMany({
      where: { id: { in: ordered } },
      data: { adminElevationEpoch: { increment: 1 } },
    });

    const active = await tx.adminElevation.findMany({
      where: { activeSessionId: { in: ordered }, endedAt: null },
      select: { id: true, userId: true, sessionId: true },
    });
    if (active.length === 0) {
      return 0;
    }

    const ended = await tx.adminElevation.updateMany({
      where: { id: { in: active.map((row) => row.id) }, endedAt: null },
      data: { activeSessionId: null, endedAt: now, endReason: reason },
    });
    if (ended.count === 0) {
      return 0;
    }

    for (const row of active) {
      await this.audit.append(tx, {
        action: 'ADMIN_ELEVATION_ENDED',
        actorType: 'SYSTEM',
        actorId: row.userId,
        targetType: 'AdminElevation',
        targetId: row.id,
        result: 'SUCCESS',
        reason,
        occurredAt: now.toISOString(),
      });
    }
    return ended.count;
  }

  /** Revokes elevations of every session of the user (ban, credential change). */
  async revokeForUser(
    tx: TransactionClient,
    userId: string,
    reason: AdminElevationEndReason,
    now: Date,
  ): Promise<number> {
    const sessions = await tx.session.findMany({
      where: { userId },
      select: { id: true },
    });
    return this.revokeForSessions(
      tx,
      sessions.map((session) => session.id),
      reason,
      now,
    );
  }
}

