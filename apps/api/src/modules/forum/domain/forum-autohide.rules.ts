/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-autohide.rules.ts
 *
 * 🎯 Purpose:
 * Rules of auto-hiding reported posts (owner 2026-11-30): a configurable
 * number of different reporters whose accounts are older than 7 days.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export const AUTOHIDE_DEFAULT_THRESHOLD = 3;
export const AUTOHIDE_MAX_THRESHOLD = 50;
const REPORTER_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Accounts created at or before this moment count towards auto-hiding. */
export const reporterCountsSince = (now: Date): Date =>
  new Date(now.getTime() - REPORTER_MIN_AGE_MS);
