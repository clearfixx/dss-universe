/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-attempt-limiter.ts
 *
 * Purpose: Per-user brute-force limit for administrative password confirmation
 * (AS-04): at most ADMIN_ELEVATION_ATTEMPT_LIMIT attempts per window, counted
 * across all main sessions of the user.
 *
 * Semantics (reservation model):
 * • reserveAttempt() counts an attempt BEFORE the password is checked, so
 *   concurrent requests cannot exceed the limit;
 * • a failed attempt keeps its reservation (it counts);
 * • a successful attempt releases only its own reservation (DECR). It never
 *   deletes the counter, so concurrent failures and a fresh lock survive;
 * • a lock is set once, when the limit is exceeded, and expires by TTL. No
 *   path makes a lock permanent, so the main account cannot be locked forever;
 * • releaseReservation() undoes a reservation when the request was rejected
 *   for a reason unrelated to the password (session/authority state).
 *
 * Redis failures propagate; callers fail closed with SERVICE_UNAVAILABLE.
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

// Releases one reservation. Never creates a counter and never removes a lock.
const RELEASE_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 then
  local remaining = redis.call('DECR', KEYS[1])
  if remaining <= 0 then redis.call('DEL', KEYS[1]) end
end
return 1
`;

@Injectable()
export class AdminElevationAttemptLimiter {
  constructor(@Inject(REDIS_CONNECTION) private readonly redis: IORedis) {}

  /** True when the attempt is admitted. Counts it before the password check. */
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

  /** Successful confirmation: releases only its own reservation. */
  async confirmSuccess(userId: string): Promise<void> {
    await this.redis.eval(RELEASE_SCRIPT, 1, this.attemptsKey(userId));
  }

  /** Undoes a reservation for a request rejected for non-password reasons. */
  async releaseReservation(userId: string): Promise<void> {
    await this.confirmSuccess(userId);
  }

  private attemptsKey(userId: string): string {
    return `dss:admin-elevation:attempts:${userId}`;
  }

  private lockKey(userId: string): string {
    return `dss:admin-elevation:locked:${userId}`;
  }
}
