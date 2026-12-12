/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locale-selection.ts
 *
 * 🎯 Purpose:
 * Server-side contract for changing the interface locale: canonicalization,
 * activity check, cookie options and a safe return path.
 *
 * ⚠️ Important:
 * • Arbitrary or inactive values are rejected; the cookie is never trusted alone
 *   (request.ts resolves it against active locales again).
 * • The return path must be a same-origin path. Absolute URLs and protocol-relative
 *   paths are rejected to prevent open redirects.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { LOCALE_COOKIE, normalizeLocaleCode } from "@dss/localization";

export type SelectionResult =
  | { ok: true; locale: string }
  | { ok: false; reason: "not-string" | "invalid-code" | "not-active" };

/** Canonicalizes a requested locale and checks that it is active. */
export function canonicalizeSelection(
  input: unknown,
  activeLocales: readonly string[],
): SelectionResult {
  if (typeof input !== "string") return { ok: false, reason: "not-string" };
  const canonical = normalizeLocaleCode(input);
  if (canonical === null) return { ok: false, reason: "invalid-code" };
  const active = activeLocales
    .map((code) => normalizeLocaleCode(code))
    .includes(canonical);
  return active
    ? { ok: true, locale: canonical }
    : { ok: false, reason: "not-active" };
}

export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Cookie options for the locale choice. HttpOnly: only the server reads it. */
export function localeCookieOptions(secure: boolean) {
  return {
    name: LOCALE_COOKIE,
    path: "/",
    sameSite: "lax" as const,
    httpOnly: true,
    secure,
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
  };
}

/**
 * Keeps the visitor on the same page after a language change. Only a path that
 * starts with a single slash and contains no backslash is accepted; anything
 * else returns to the root.
 */
export function safeReturnPath(path: unknown): string {
  if (typeof path !== "string") return "/";
  if (path.length > 2048) return "/";
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  if (path.includes("\\") || /[\u0000-\u001f]/.test(path)) return "/";
  return path;
}
