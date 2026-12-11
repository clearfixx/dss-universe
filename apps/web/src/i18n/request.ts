/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/request.ts
 *
 * 🎯 Purpose:
 * next-intl request configuration. The locale comes from a cookie (no locale
 * URL segment), so existing addresses do not change.
 *
 * ⚠️ Important:
 * • Priority per message: selected published, published Ukrainian, bundled.
 * • Any localization read failure falls back to Ukrainian; the page still renders.
 * • timeZone is pinned to UTC (hydration). The display time zone is an owner decision.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  resolveLocale,
  unflattenMessages,
} from "@dss/localization";

import { createPageLocalization } from "./catalog-source";
import type { CatalogSnapshot } from "./localization-snapshot";
import { resolveMessages } from "./localization-snapshot";

export const DISPLAY_TIME_ZONE = "UTC";

async function readOrNull(
  read: () => Promise<CatalogSnapshot>,
  locale: string,
): Promise<CatalogSnapshot | null> {
  try {
    return await read();
  } catch (error) {
    // Name and reason only: never the translation text.
    console.warn(
      `[i18n] catalog ${locale} unavailable: ${error instanceof Error ? error.name : "unknown"}`,
    );
    return null;
  }
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const page = createPageLocalization();

  let active: string[];
  try {
    active = await page.activeLocales();
  } catch {
    active = [DEFAULT_LOCALE];
  }
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, active);

  const [selected, ukrainian] = await Promise.all([
    locale === DEFAULT_LOCALE
      ? Promise.resolve(null)
      : readOrNull(() => page.catalog(locale), locale),
    readOrNull(() => page.catalog(DEFAULT_LOCALE), DEFAULT_LOCALE),
  ]);

  const { messages } = resolveMessages(selected, ukrainian);
  return {
    locale,
    messages: unflattenMessages(messages),
    timeZone: DISPLAY_TIME_ZONE,
  };
});
