import type IORedis from 'ioredis';

import { AdminElevationAttemptLimiter } from './admin-elevation-attempt-limiter';
import {
  ADMIN_ELEVATION_ATTEMPT_LIMIT,
  ADMIN_ELEVATION_ATTEMPT_LOCK_MS,
  ADMIN_ELEVATION_ATTEMPT_WINDOW_MS,
} from './admin-elevation.policy';

function limiterWith(evalImpl: jest.Mock): {
  limiter: AdminElevationAttemptLimiter;
  eval_: jest.Mock;
} {
  return {
    limiter: new AdminElevationAttemptLimiter({
      eval: evalImpl,
    } as unknown as IORedis),
    eval_: evalImpl,
  };
}

describe('AdminElevationAttemptLimiter (AS-04)', () => {
  it('reserves an attempt atomically with the window, lock and token parameters', async () => {
    const { limiter, eval_ } = limiterWith(
      jest.fn().mockResolvedValue('token-a'),
    );

    await expect(limiter.reserveAttempt('user-1')).resolves.toBe('token-a');

    const args = eval_.mock.calls[0] as unknown[];
    expect(args.slice(2, 5)).toEqual([
      'dss:admin-elevation:attempts:user-1',
      'dss:admin-elevation:locked:user-1',
      'dss:admin-elevation:window:user-1',
    ]);
    expect(args.slice(5, 8)).toEqual([
      String(ADMIN_ELEVATION_ATTEMPT_WINDOW_MS),
      String(ADMIN_ELEVATION_ATTEMPT_LIMIT),
      String(ADMIN_ELEVATION_ATTEMPT_LOCK_MS),
    ]);
    expect(typeof args[8]).toBe('string');
    expect(args[8]).not.toBe('');
  });

  it('denies an attempt when the script returns nil', async () => {
    const { limiter } = limiterWith(jest.fn().mockResolvedValue(null));
    await expect(limiter.reserveAttempt('user-1')).resolves.toBeNull();
  });

  it('keys the limit by user, so a new session shares the same counter', async () => {
    const { limiter, eval_ } = limiterWith(
      jest.fn().mockResolvedValue('token-a'),
    );
    await limiter.reserveAttempt('user-1');
    await limiter.reserveAttempt('user-1');
    const keys = eval_.mock.calls.map((call) => (call as unknown[])[2]);
    expect(new Set(keys).size).toBe(1);
  });

  it('releases a reservation only against its own window token', async () => {
    const { limiter, eval_ } = limiterWith(jest.fn().mockResolvedValue(1));
    await limiter.confirmSuccess('user-1', 'token-a');
    const args = eval_.mock.calls[0] as unknown[];
    expect(args.slice(2)).toEqual([
      'dss:admin-elevation:attempts:user-1',
      'dss:admin-elevation:window:user-1',
      'token-a',
    ]);
    expect(args.slice(2)).not.toContain('dss:admin-elevation:locked:user-1');
  });
});
