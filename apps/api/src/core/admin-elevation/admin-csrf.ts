/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-csrf.ts
 *
 * Purpose: Session-bound CSRF token for administrative mutations (AS-05).
 *
 * Token = `${issuedAtSeconds}.${hmac}` where hmac = HMAC-SHA256 over the
 * Session.id and issuedAt, keyed by a server-only secret derived from the JWT
 * access secret (no new environment variable). Properties:
 * • bound to the trusted main session: another session's token fails;
 * • expires after ADMIN_CSRF_TTL_MS; future-dated tokens are rejected;
 * • verified server-side on every administrative mutation, regardless of
 *   whether the request carries cookies, because the web tier forwards bearer
 *   tokens to the API;
 * • the secret, the token and the hmac never reach logs or audit records.
 */

import { createHmac, timingSafeEqual } from 'crypto';

export const ADMIN_CSRF_HEADER = 'x-dss-admin-csrf';
export const ADMIN_CSRF_TTL_MS = 60 * 60 * 1000;
const CLOCK_SKEW_MS = 30 * 1000;

/**
 * Fails closed: there is no fallback secret. Without JWT_ACCESS_SECRET no
 * token can be issued or verified. In production a secret shorter than 32
 * characters is refused as well.
 */
function signingKey(): Buffer {
  const base = process.env.JWT_ACCESS_SECRET;
  if (!base) {
    throw new Error('JWT_ACCESS_SECRET is required for admin CSRF tokens.');
  }
  if (process.env.NODE_ENV === 'production' && base.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be at least 32 characters.');
  }
  return createHmac('sha256', base).update('dss-admin-csrf-key-v1').digest();
}

function mac(sessionId: string, issuedAtSeconds: number): string {
  return createHmac('sha256', signingKey())
    .update(`admin-csrf-v1|${sessionId}|${issuedAtSeconds}`)
    .digest('hex');
}

/** Issues a token bound to the trusted session. */
export function issueAdminCsrfToken(
  sessionId: string,
  now: Date,
): { token: string; expiresAt: Date } {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return {
    token: `${issuedAt}.${mac(sessionId, issuedAt)}`,
    expiresAt: new Date(issuedAt * 1000 + ADMIN_CSRF_TTL_MS),
  };
}

/** Verifies presence, format, binding, signature, and freshness. */
export function verifyAdminCsrfToken(
  token: string | undefined,
  sessionId: string,
  now: Date,
): boolean {
  if (!token || token.length > 200) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [issuedRaw, provided] = parts;
  if (!/^\d{1,12}$/.test(issuedRaw)) {
    return false;
  }
  const issuedAt = Number(issuedRaw);
  const issuedAtMs = issuedAt * 1000;
  const age = now.getTime() - issuedAtMs;
  if (age < -CLOCK_SKEW_MS || age > ADMIN_CSRF_TTL_MS) {
    return false;
  }
  const expected = Buffer.from(mac(sessionId, issuedAt), 'utf8');
  const actual = Buffer.from(provided, 'utf8');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}
