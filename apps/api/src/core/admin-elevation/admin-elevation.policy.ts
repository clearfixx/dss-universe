/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.policy.ts
 *
 * Purpose: Pure Admin Session Policy v1.0 rules (AS-01, AS-02, AS-04).
 * No I/O: every time-dependent decision takes an explicit `now`, so idle and
 * absolute boundaries can be verified with a controlled clock.
 */

export const ADMIN_ELEVATION_DEFAULT_IDLE_MINUTES = 15;
export const ADMIN_ELEVATION_MIN_IDLE_MINUTES = 5;
export const ADMIN_ELEVATION_MAX_IDLE_MINUTES = 60;
export const ADMIN_ELEVATION_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const ADMIN_ELEVATION_ATTEMPT_LIMIT = 5;
export const ADMIN_ELEVATION_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
export const ADMIN_ELEVATION_ATTEMPT_LOCK_MS = 15 * 60 * 1000;

export type AdminElevationEndReason =
  | 'MANUAL_LOCK'
  | 'IDLE_TIMEOUT'
  | 'ABSOLUTE_TIMEOUT'
  | 'SESSION_REVOKED'
  | 'AUTHORITY_CHANGED'
  | 'REPLACED';

export type AdminElevationEvaluationInput = {
  endedAt: Date | null;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  elevationAuthVersion: number;
  sessionRevokedAt: Date | null;
  userStatus: string;
  userAuthVersion: number;
};

export type AdminElevationEvaluation =
  | { state: 'ACTIVE' }
  | { state: 'ENDED'; reason: AdminElevationEndReason | null };

/**
 * Reads the owner-configurable idle timeout (AS-01). Invalid or out-of-range
 * values fall back to the default instead of widening the window.
 */
export function resolveIdleTimeoutMs(raw: string | undefined): number {
  const parsed = raw === undefined ? NaN : Number(raw);
  const minutes =
    Number.isInteger(parsed) &&
    parsed >= ADMIN_ELEVATION_MIN_IDLE_MINUTES &&
    parsed <= ADMIN_ELEVATION_MAX_IDLE_MINUTES
      ? parsed
      : ADMIN_ELEVATION_DEFAULT_IDLE_MINUTES;
  return minutes * 60 * 1000;
}

/** Initial window of a fresh elevation: idle and absolute deadlines. */
export function computeInitialDeadlines(
  now: Date,
  idleTimeoutMs: number,
): { idleExpiresAt: Date; absoluteExpiresAt: Date } {
  return {
    idleExpiresAt: new Date(now.getTime() + idleTimeoutMs),
    absoluteExpiresAt: new Date(
      now.getTime() + ADMIN_ELEVATION_ABSOLUTE_TIMEOUT_MS,
    ),
  };
}

/**
 * Idle deadline after an accepted activity. It is capped by the absolute
 * deadline, so activity can never extend the elevation beyond AS-02.
 */
export function computeActivityIdleDeadline(
  now: Date,
  idleTimeoutMs: number,
  absoluteExpiresAt: Date,
): Date {
  const candidate = now.getTime() + idleTimeoutMs;
  return new Date(Math.min(candidate, absoluteExpiresAt.getTime()));
}

/**
 * Decides whether a stored elevation still authorises administrative access.
 * Order matters: an explicit end always wins; otherwise revocation and
 * authority changes are checked before the clock deadlines.
 */
export function evaluateElevation(
  input: AdminElevationEvaluationInput,
  now: Date,
): AdminElevationEvaluation {
  if (input.endedAt !== null) {
    return { state: 'ENDED', reason: null };
  }
  if (input.sessionRevokedAt !== null) {
    return { state: 'ENDED', reason: 'SESSION_REVOKED' };
  }
  if (
    input.userStatus !== 'ACTIVE' ||
    input.userAuthVersion !== input.elevationAuthVersion
  ) {
    return { state: 'ENDED', reason: 'AUTHORITY_CHANGED' };
  }
  if (now.getTime() >= input.absoluteExpiresAt.getTime()) {
    return { state: 'ENDED', reason: 'ABSOLUTE_TIMEOUT' };
  }
  if (now.getTime() >= input.idleExpiresAt.getTime()) {
    return { state: 'ENDED', reason: 'IDLE_TIMEOUT' };
  }
  return { state: 'ACTIVE' };
}
