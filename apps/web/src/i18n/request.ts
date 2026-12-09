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
 * • builds messages from the Ukrainian fallback plus published values;
 * • falls back to the fallback when the catalog read fails.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import {
  loadActiveLocales,
  loadPublishedMessages,
} from "./catalog-source";
import {
  mergePublishedMessages,
  unflattenMessages,
  type FlatMessages,
} from "./catalog";
import fallbackMessages from "./messages/uk.json";
import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "./locales";

const FALLBACK: FlatMessages = fallbackMessages;

async function readPublished(locale: string): Promise<FlatMessages> {
  try {
    return await loadPublishedMessages(locale);
  } catch {
    // A catalog outage must not break the page: show the Ukrainian text.
    return {};
  }
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const activeLocales = await loadActiveLocales().catch(() => [
    DEFAULT_LOCALE,
  ]);
  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    activeLocales,
  );
  const published = await readPublished(locale);
  return {
    locale,
    messages: unflattenMessages(mergePublishedMessages(FALLBACK, published)),
  };
});
