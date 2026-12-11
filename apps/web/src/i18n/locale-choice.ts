/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locale-choice.ts
 *
 * 🎯 Purpose:
 * Pure, dependency-injected logic of a locale change: canonicalize, check the
 * authoritative active list, write the cookie only on a confirmed result, and
 * validate the return path. No "use server" here, so it is not a public action.
 *
 * ⚠️ Important:
 * • If the active list cannot be read authoritatively, the cookie is NOT written.
 * • Failure is returned to the caller, never hidden.
 * • safeReturnPath decodes and normalizes the path before deciding.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { LOCALE_COOKIE, normalizeLocaleCode } from "@dss/localization";

export type LocaleChoiceResult =
  | { ok: true; locale: string }
  | {
      ok: false;
      reason: "not-string" | "invalid-code" | "not-active" | "unavailable";
    };

export type CookieOptions = {
  path: string;
  sameSite: "lax";
  httpOnly: true;
  secure: boolean;
  maxAge: number;
};

export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function localeCookieOptions(secure: boolean): CookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure,
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
  };
}

export async function applyLocaleChoice(
  input: unknown,
  readAuthoritativeActive: () => Promise<{
    codes: readonly string[];
    confirmed: boolean;
  }>,
  writeCookie: (name: string, value: string, options: CookieOptions) => void,
  secure: boolean,
): Promise<LocaleChoiceResult> {
  if (typeof input !== "string") return { ok: false, reason: "not-string" };
  const canonical = normalizeLocaleCode(input);
  if (canonical === null) return { ok: false, reason: "invalid-code" };

  let active: { codes: readonly string[]; confirmed: boolean };
  try {
    active = await readAuthoritativeActive();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  // Only a confirmed list may decide. A stale list is not a basis for a cookie.
  if (!active.confirmed) return { ok: false, reason: "unavailable" };

  const codes = active.codes.map((code) => normalizeLocaleCode(code));
  if (!codes.includes(canonical)) return { ok: false, reason: "not-active" };

  writeCookie(LOCALE_COOKIE, canonical, localeCookieOptions(secure));
  return { ok: true, locale: canonical };
}

const ORIGIN = "http://same-origin.invalid";

/**
 * Returns a same-origin path to return to after a locale change. Encoded forms
 * are decoded (up to three times) before the decision. Anything that would
 * resolve to another origin, or contains a backslash or control character,
 * returns "/".
 */
export function safeReturnPath(path: unknown): string {
  if (typeof path !== "string" || path.length === 0 || path.length > 2048) {
    return "/";
  }
  let decoded = path;
  for (let i = 0; i < 3; i += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return "/";
    }
  }
  for (const candidate of [path, decoded]) {
    if (!candidate.startsWith("/") || candidate.startsWith("//")) return "/";
    if (candidate.includes("\\") || /[\u0000-\u001f\u007f]/.test(candidate)) {
      return "/";
    }
    const resolved = new URL(candidate, ORIGIN);
    if (resolved.origin !== ORIGIN) return "/";
  }
  return path;
}
