/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locales.ts
 *
 * 🎯 Purpose:
 * Locale code rules and active-locale resolution for the interface.
 * Ukrainian is the default and cannot be disabled.
 *
 * 🧠 Responsibilities:
 * • normalizes BCP-47-like codes (en, en-US);
 * • falls back to the default locale for unknown or disabled codes.
 *
 * ⚠️ Important:
 * The active list comes from the localization registry, never from a
 * hard-coded list of languages.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const DEFAULT_LOCALE = "uk";
export const LOCALE_COOKIE = "dss_locale";

const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;

/**
 * Returns the canonical form of a locale code (`en-us` → `en-US`),
 * or null when the value is not a plausible language tag.
 */
export function normalizeLocaleCode(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!LOCALE_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed
    .split("-")
    .map((part, index) =>
      index > 0 && part.length === 2 ? part.toUpperCase() : part,
    )
    .join("-");
}

/**
 * Picks the locale to render. A requested code is used only when it is
 * an active locale; otherwise the default locale is returned.
 */
export function resolveLocale(
  requested: string | null | undefined,
  activeLocales: readonly string[],
): string {
  if (!requested) {
    return DEFAULT_LOCALE;
  }
  const normalized = normalizeLocaleCode(requested);
  if (!normalized) {
    return DEFAULT_LOCALE;
  }
  const match = activeLocales.find(
    (locale) => locale.toLowerCase() === normalized.toLowerCase(),
  );
  return match ?? DEFAULT_LOCALE;
}
