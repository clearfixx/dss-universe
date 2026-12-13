/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-attempt-limiter.ts
 *
 * Purpose: Per-user brute-force limit for administrative password confirmation
 * (AS-04). Keys are per user, not per session, so opening a new tab or session
 * does not reset the count.
 *
 * Each attempt is reserved atomically before the password is checked. This
 * keeps the limit exact under concurrent requests: at most
 * ADMIN_ELEVATION_ATTEMPT_LIMIT attempts are admitted per window.
 */

import { Inject, Injectable } from '@nestjs/common';
import type IORedis from 'ioredis';

import { REDIS_CONNECTION } from '@api/core/cache';

import {
  ADMIN_ELEVATION_ATTEMPT_LIMIT,
  ADMIN_ELEVATION_ATTEMPT_LOCK_MS,
  ADMIN_ELEVATION_ATTEMPT_WINDOW_MS,
} from './admin-elevation.policy';

const RESERVE_SCRIPT = `
local attempts = redis.call('INCR', KEYS[1])
if attempts == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
if attempts > tonumber(ARGV[2]) then
  if attempts == tonumber(ARGV[2]) + 1 then
    redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  end
  return 0
end
if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
return 1
`;

@Injectable()
export class AdminElevationAttemptLimiter {
  constructor(@Inject(REDIS_CONNECTION) private readonly redis: IORedis) {}

  /** Returns true when the attempt is admitted. Counts it before the check. */
  async reserveAttempt(userId: string): Promise<boolean> {
    const admitted = await this.redis.eval(
      RESERVE_SCRIPT,
      2,
      this.attemptsKey(userId),
      this.lockKey(userId),
      String(ADMIN_ELEVATION_ATTEMPT_WINDOW_MS),
      String(ADMIN_ELEVATION_ATTEMPT_LIMIT),
      String(ADMIN_ELEVATION_ATTEMPT_LOCK_MS),
    );
    return admitted === 1;
  }

  /** Clears the counters after a successful password confirmation. */
  async clear(userId: string): Promise<void> {
    await this.redis.del(this.attemptsKey(userId), this.lockKey(userId));
  }

  private attemptsKey(userId: string): string {
    return `dss:admin-elevation:attempts:${userId}`;
  }

  private lockKey(userId: string): string {
    return `dss:admin-elevation:locked:${userId}`;
  }
}
