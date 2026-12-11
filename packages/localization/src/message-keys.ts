/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/message-keys.ts
 *
 * 🎯 Purpose:
 * Single runtime contract for localization message keys.
 *
 * 🧠 Responsibilities:
 * • accepts only dot-separated segments of camelCase-like names;
 * • rejects prototype-sensitive and empty segments;
 * • bounds key length and depth.
 *
 * ⚠️ Important:
 * Keys come from untrusted boundaries (published catalog, API).
 * TypeScript types alone do not protect these inputs at runtime.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

const SEGMENT_PATTERN = /^[a-z][A-Za-z0-9]*$/;
const FORBIDDEN_SEGMENTS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export const MAX_KEY_LENGTH = 200;
export const MAX_KEY_DEPTH = 8;

export function isValidMessageKey(key: unknown): key is string {
  if (typeof key !== "string" || key.length === 0) {
    return false;
  }
  if (key.length > MAX_KEY_LENGTH) {
    return false;
  }
  const segments = key.split(".");
  if (segments.length > MAX_KEY_DEPTH) {
    return false;
  }
  return segments.every(
    (segment) =>
      SEGMENT_PATTERN.test(segment) && !FORBIDDEN_SEGMENTS.has(segment),
  );
}
