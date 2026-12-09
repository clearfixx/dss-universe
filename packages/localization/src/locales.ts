/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locales.ts
 *
 * 🎯 Purpose:
 * Locale code contract for the interface and active-locale resolution.
 * Ukrainian is the default and cannot be disabled.
 *
 * 🧠 Responsibilities:
 * • canonicalizes codes with Intl.getCanonicalLocales;
 * • accepts only the News subset: language `xx` or `xx-XX`;
 * • falls back to the default locale for unknown, invalid or disabled codes.
 *
 * ⚠️ Important:
 * Script subtags (`sr-Latn`, `zh-Hant-TW`) are rejected because News
 * `language` does not store them. Extending the contract is an owner
 * decision that must change News and this module together.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const DEFAULT_LOCALE = "uk";
export const LOCALE_COOKIE = "dss_locale";

/** Same structural rule as News `language` (apps/api news services). */
const NEWS_LANGUAGE_PATTERN = /^[a-z]{2}(?:-[A-Z]{2})?$/;
const MAX_INPUT_LENGTH = 16;

/**
 * Returns the canonical News-compatible form of a locale code
 * (` EN-us ` → `en-US`), or null when the value is not accepted.
 * Never throws.
 */
export function normalizeLocaleCode(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_INPUT_LENGTH) {
    return null;
  }
  let canonical: string;
  try {
    const [first] = Intl.getCanonicalLocales(trimmed);
    if (first === undefined) {
      return null;
    }
    canonical = first;
  } catch {
    return null;
  }
  return NEWS_LANGUAGE_PATTERN.test(canonical) ? canonical : null;
}

/**
 * Picks the locale to render. A requested code is used only when it is
 * an active locale; otherwise the default locale is returned.
 */
export function resolveLocale(
  requested: unknown,
  activeLocales: readonly string[],
): string {
  const normalized = normalizeLocaleCode(requested);
  if (normalized === null) {
    return DEFAULT_LOCALE;
  }
  const match = activeLocales.find(
    (locale) => normalizeLocaleCode(locale) === normalized,
  );
  return match === undefined ? DEFAULT_LOCALE : normalized;
}
