/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/dss-runtime.server.ts
 *
 * 🎯 Purpose:
 * Per-request runtime: resolves the interface locale from the cookie, reads the
 * catalogs, and returns the locale-aware payload. Server Components use
 * getDssTranslations(); the root layout passes the payload to the client provider.
 *
 * ⚠️ Important:
 * • Wrapped in React cache(): one read set per request, no matter how many
 *   consumers call it.
 * • Any read failure falls back to Ukrainian; the page still renders.
 * • Failures are logged by error kind only, never with translation text.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  resolveLocale,
} from "@dss/localization";

import { createPageLocalization } from "./catalog-source";
import { localizationErrorKind } from "./localization-errors";
import {
  buildDssPayload,
  createDssTranslator,
  type DssPayload,
} from "./dss-translator";
import { resolveMessages, type CatalogSnapshot } from "./localization-snapshot";

export const DISPLAY_TIME_ZONE = "UTC";

async function readOrNull(
  read: () => Promise<CatalogSnapshot>,
  locale: string,
): Promise<CatalogSnapshot | null> {
  try {
    return await read();
  } catch (error) {
    console.warn(
      `[i18n] catalog ${locale} unavailable: ${localizationErrorKind(error)}`,
    );
    return null;
  }
}

export const getDssRuntime = cache(async (): Promise<DssPayload> => {
  const cookieStore = await cookies();
  const page = createPageLocalization();

  let active: string[];
  try {
    active = (await page.activeLocales()).codes;
  } catch (error) {
    console.warn(
      `[i18n] active locales unavailable: ${localizationErrorKind(error)}`,
    );
    active = [DEFAULT_LOCALE];
  }
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, active);

  const [selected, ukrainian] = await Promise.all([
    locale === DEFAULT_LOCALE
      ? Promise.resolve(null)
      : readOrNull(() => page.catalog(locale), locale),
    readOrNull(() => page.catalog(DEFAULT_LOCALE), DEFAULT_LOCALE),
  ]);

  const resolved = resolveMessages(selected, ukrainian);
  return buildDssPayload(locale, DISPLAY_TIME_ZONE, resolved);
});

/** Server-side translator for a namespace, bound to the request's locale runtime. */
export async function getDssTranslations(namespace?: string) {
  const payload = await getDssRuntime();
  const translator = createDssTranslator(payload);
  return namespace === undefined ? translator.t : translator.scope(namespace);
}
