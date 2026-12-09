/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/request.ts
 *
 * 🎯 Purpose:
 * next-intl request configuration. The locale is read from a cookie
 * (no locale URL segment), so existing addresses do not change.
 *
 * 🧠 Responsibilities:
 * • resolves the cookie locale against active locales;
 * • builds messages from the Ukrainian fallback plus valid published values;
 * • falls back to the fallback when the catalog read fails.
 *
 * ⚠️ Important:
 * timeZone is pinned to UTC so server and client render dates identically
 * (hydration). The display time zone is a pending owner decision.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { buildCatalog, type FlatMessages } from "./catalog";
import { loadActiveLocales, loadPublishedMessages } from "./catalog-source";
import fallbackMessages from "./messages/uk.json";
import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "./locales";

export const DISPLAY_TIME_ZONE = "UTC";

const FALLBACK: FlatMessages = fallbackMessages;

async function readPublished(locale: string): Promise<unknown> {
  try {
    return await loadPublishedMessages(locale);
  } catch {
    // A catalog outage must not break the page: show the Ukrainian text.
    return {};
  }
}

async function readActiveLocales(): Promise<readonly string[]> {
  try {
    return await loadActiveLocales();
  } catch {
    return [DEFAULT_LOCALE];
  }
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    await readActiveLocales(),
  );
  const { messages, rejected } = buildCatalog(
    FALLBACK,
    await readPublished(locale),
  );
  if (rejected.length > 0) {
    // Keys and reasons only: translation text is never logged.
    console.warn(
      `[i18n] ${rejected.length} published translation(s) ignored`,
      rejected.map((item) => `${item.key}: ${item.reason}`),
    );
  }
  return { locale, messages, timeZone: DISPLAY_TIME_ZONE };
});
