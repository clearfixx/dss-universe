import {
  ADMIN_ELEVATION_ABSOLUTE_TIMEOUT_MS,
  computeActivityIdleDeadline,
  computeInitialDeadlines,
  evaluateElevation,
  resolveIdleTimeoutMs,
  type AdminElevationEvaluationInput,
} from './admin-elevation.policy';

const T0 = new Date('2026-12-13T10:00:00.000Z');
const IDLE_MS = 15 * 60 * 1000;
const MINUTE = 60 * 1000;

function activeInput(
  overrides: Partial<AdminElevationEvaluationInput> = {},
): AdminElevationEvaluationInput {
  const deadlines = computeInitialDeadlines(T0, IDLE_MS);
  return {
    endedAt: null,
    idleExpiresAt: deadlines.idleExpiresAt,
    absoluteExpiresAt: deadlines.absoluteExpiresAt,
    elevationAuthVersion: 3,
    sessionRevokedAt: null,
    userStatus: 'ACTIVE',
    userAuthVersion: 3,
    ...overrides,
  };
}

describe('admin elevation policy (AS-01, AS-02)', () => {
  it('defaults the idle timeout to 15 minutes and clamps owner overrides', () => {
    expect(resolveIdleTimeoutMs(undefined)).toBe(15 * MINUTE);
    expect(resolveIdleTimeoutMs('30')).toBe(30 * MINUTE);
    expect(resolveIdleTimeoutMs('1')).toBe(15 * MINUTE);
    expect(resolveIdleTimeoutMs('500')).toBe(15 * MINUTE);
    expect(resolveIdleTimeoutMs('abc')).toBe(15 * MINUTE);
    expect(resolveIdleTimeoutMs('5.5')).toBe(15 * MINUTE);
  });

  it('keeps the elevation active one millisecond before the idle deadline', () => {
    const now = new Date(T0.getTime() + IDLE_MS - 1);
    expect(evaluateElevation(activeInput(), now)).toEqual({ state: 'ACTIVE' });
  });

  it('ends the elevation exactly at the idle deadline', () => {
    const now = new Date(T0.getTime() + IDLE_MS);
    expect(evaluateElevation(activeInput(), now)).toEqual({
      state: 'ENDED',
      reason: 'IDLE_TIMEOUT',
    });
  });

  it('ends the elevation exactly at the absolute deadline even when idle is fresh', () => {
    const absolute = new Date(
      T0.getTime() + ADMIN_ELEVATION_ABSOLUTE_TIMEOUT_MS,
    );
    const input = activeInput({
      idleExpiresAt: new Date(absolute.getTime() + MINUTE),
    });
    expect(evaluateElevation(input, new Date(absolute.getTime() - 1))).toEqual({
      state: 'ACTIVE',
    });
    expect(evaluateElevation(input, absolute)).toEqual({
      state: 'ENDED',
      reason: 'ABSOLUTE_TIMEOUT',
    });
  });

  it('caps activity so it can never extend past the absolute deadline', () => {
    const absolute = new Date(T0.getTime() + 10 * MINUTE);
    const capped = computeActivityIdleDeadline(
      new Date(T0.getTime() + 9 * MINUTE),
      IDLE_MS,
      absolute,
    );
    expect(capped.getTime()).toBe(absolute.getTime());
  });

  it('treats a revoked session as an ended elevation', () => {
    expect(
      evaluateElevation(activeInput({ sessionRevokedAt: T0 }), T0),
    ).toEqual({ state: 'ENDED', reason: 'SESSION_REVOKED' });
  });

  it('treats a changed authVersion or a non-active user as an authority change', () => {
    expect(evaluateElevation(activeInput({ userAuthVersion: 4 }), T0)).toEqual({
      state: 'ENDED',
      reason: 'AUTHORITY_CHANGED',
    });
    expect(
      evaluateElevation(activeInput({ userStatus: 'BANNED' }), T0),
    ).toEqual({ state: 'ENDED', reason: 'AUTHORITY_CHANGED' });
  });

  it('never revives an explicitly ended elevation', () => {
    expect(evaluateElevation(activeInput({ endedAt: T0 }), T0)).toEqual({
      state: 'ENDED',
      reason: null,
    });
  });
});
