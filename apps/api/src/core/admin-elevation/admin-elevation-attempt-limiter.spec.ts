import type IORedis from 'ioredis';

import { AdminElevationAttemptLimiter } from './admin-elevation-attempt-limiter';
import {
  ADMIN_ELEVATION_ATTEMPT_LIMIT,
  ADMIN_ELEVATION_ATTEMPT_LOCK_MS,
  ADMIN_ELEVATION_ATTEMPT_WINDOW_MS,
} from './admin-elevation.policy';

describe('AdminElevationAttemptLimiter (AS-04)', () => {
  it('reserves an attempt atomically with the window and lock parameters', async () => {
    const eval_ = jest.fn().mockResolvedValue(1);
    const limiter = new AdminElevationAttemptLimiter({
      eval: eval_,
    } as unknown as IORedis);

    await expect(limiter.reserveAttempt('user-1')).resolves.toBe(true);

    const args = eval_.mock.calls[0] as unknown[];
    expect(args.slice(2)).toEqual([
      'dss:admin-elevation:attempts:user-1',
      'dss:admin-elevation:locked:user-1',
      String(ADMIN_ELEVATION_ATTEMPT_WINDOW_MS),
      String(ADMIN_ELEVATION_ATTEMPT_LIMIT),
      String(ADMIN_ELEVATION_ATTEMPT_LOCK_MS),
    ]);
  });

  it('denies an attempt when the script reports the limit is reached', async () => {
    const limiter = new AdminElevationAttemptLimiter({
      eval: jest.fn().mockResolvedValue(0),
    } as unknown as IORedis);
    await expect(limiter.reserveAttempt('user-1')).resolves.toBe(false);
  });

  it('keys the limit by user, so a new session shares the same counter', async () => {
    const eval_ = jest.fn().mockResolvedValue(1);
    const limiter = new AdminElevationAttemptLimiter({
      eval: eval_,
    } as unknown as IORedis);
    await limiter.reserveAttempt('user-1');
    await limiter.reserveAttempt('user-1');
    const keys = eval_.mock.calls.map((call) => (call as unknown[])[2]);
    expect(new Set(keys).size).toBe(1);
  });

  it('releases only its own reservation on success and never touches the lock key', async () => {
    const eval_ = jest.fn().mockResolvedValue(1);
    const limiter = new AdminElevationAttemptLimiter({
      eval: eval_,
    } as unknown as IORedis);
    await limiter.confirmSuccess('user-1');
    const args = eval_.mock.calls[0] as unknown[];
    expect(args[1]).toBe(1);
    expect(args.slice(2)).toEqual(['dss:admin-elevation:attempts:user-1']);
  });
});
