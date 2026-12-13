/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.clock.ts
 *
 * Purpose: Injectable clock so idle and absolute boundaries can be tested with
 * a controlled time source. Production uses the system clock.
 */

export interface AdminElevationClock {
  now(): Date;
}

export const ADMIN_ELEVATION_CLOCK = Symbol('ADMIN_ELEVATION_CLOCK');

export const SYSTEM_ADMIN_ELEVATION_CLOCK: AdminElevationClock = {
  now: () => new Date(),
};

export const ADMIN_ELEVATION_IDLE_TIMEOUT_MS = Symbol(
  'ADMIN_ELEVATION_IDLE_TIMEOUT_MS',
);
