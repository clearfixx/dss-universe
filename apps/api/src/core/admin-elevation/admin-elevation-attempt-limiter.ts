/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-attempt-limiter.ts
 *
 * Purpose: Per-user brute-force limit for administrative password confirmation
 * (AS-04): at most ADMIN_ELEVATION_ATTEMPT_LIMIT attempts per window, counted
 * across all main sessions of the user.
 *
 * Semantics (reservation model, generation-bound):
 * • reserveAttempt() counts an attempt BEFORE the password is checked, so
 *   concurrent requests cannot exceed the limit. It returns the token of the
 *   window that admitted the attempt, or null when the attempt is denied;
 * • every window has a random token. A reservation can release only while the
 *   window that admitted it is still the current one (same token). A release
 *   that arrives after the window expired, or after a new window started, is a
 *   no-op, so an old reservation never decrements a newer window;
 * • a failed attempt keeps its reservation (it counts);
 * • a successful attempt releases only its own reservation. It never deletes
 *   the lock, so concurrent failures and a fresh lock survive;
 * • a lock is set once, when the limit is exceeded, and expires by TTL. No
 *   path makes a lock permanent, so the main account cannot be locked forever;
 * • releaseReservation() undoes a reservation when the request was rejected
 *   for a reason unrelated to the password (session/authority state).
 *
 * Redis failures propagate; callers fail closed with SERVICE_UNAVAILABLE.
 */

import { randomUUID } from 'crypto';

import { Inject, Injectable } from '@nestjs/common';
import type IORedis from 'ioredis';

import { REDIS_CONNECTION } from '@api/core/cache';

import {
  ADMIN_ELEVATION_ATTEMPT_LIMIT,
  ADMIN_ELEVATION_ATTEMPT_LOCK_MS,
  ADMIN_ELEVATION_ATTEMPT_WINDOW_MS,
} from './admin-elevation.policy';

// KEYS: 1 attempts, 2 lock, 3 window token.
// ARGV: 1 window ms, 2 limit, 3 lock ms, 4 candidate token for a new window.
// Returns the window token when admitted, nil when denied.
const RESERVE_SCRIPT = `
local attempts = redis.call('INCR', KEYS[1])
if attempts == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  redis.call('SET', KEYS[3], ARGV[4], 'PX', ARGV[1])
end
if attempts > tonumber(ARGV[2]) then
  if attempts == tonumber(ARGV[2]) + 1 then
    redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  end
  return nil
end
if redis.call('EXISTS', KEYS[2]) == 1 then return nil end
return redis.call('GET', KEYS[3])
`;

// KEYS: 1 attempts, 2 window token. ARGV: 1 token of the reservation.
// Releases one reservation only while its window is still current. Never
// creates a counter and never touches the lock.
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local remaining = redis.call('DECR', KEYS[1])
if remaining <= 0 then
  redis.call('DEL', KEYS[1])
  redis.call('DEL', KEYS[2])
end
return 1
`;

/** Token of the window that admitted a reservation. */
export type AttemptReservation = string;

@Injectable()
export class AdminElevationAttemptLimiter {
  constructor(@Inject(REDIS_CONNECTION) private readonly redis: IORedis) {}

  /**
   * Counts the attempt before the password check. Returns the reservation
   * token when admitted, or null when denied (limit reached or locked).
   */
  async reserveAttempt(userId: string): Promise<AttemptReservation | null> {
    const token = await this.redis.eval(
      RESERVE_SCRIPT,
      3,
      this.attemptsKey(userId),
      this.lockKey(userId),
      this.windowKey(userId),
      String(ADMIN_ELEVATION_ATTEMPT_WINDOW_MS),
      String(ADMIN_ELEVATION_ATTEMPT_LIMIT),
      String(ADMIN_ELEVATION_ATTEMPT_LOCK_MS),
      randomUUID(),
    );
    return typeof token === 'string' && token.length > 0 ? token : null;
  }

  /** Successful confirmation: releases only its own reservation. */
  async confirmSuccess(
    userId: string,
    reservation: AttemptReservation,
  ): Promise<void> {
    await this.redis.eval(
      RELEASE_SCRIPT,
      2,
      this.attemptsKey(userId),
      this.windowKey(userId),
      reservation,
    );
  }

  /** Undoes a reservation for a request rejected for non-password reasons. */
  async releaseReservation(
    userId: string,
    reservation: AttemptReservation,
  ): Promise<void> {
    await this.confirmSuccess(userId, reservation);
  }

  private attemptsKey(userId: string): string {
    return `dss:admin-elevation:attempts:${userId}`;
  }

  private lockKey(userId: string): string {
    return `dss:admin-elevation:locked:${userId}`;
  }

  private windowKey(userId: string): string {
    return `dss:admin-elevation:window:${userId}`;
  }
}
