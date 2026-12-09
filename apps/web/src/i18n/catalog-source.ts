/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog-source.ts
 *
 * 🎯 Purpose:
 * Single seam for reading the active locale list and published
 * translations. The API-backed registry replaces the stubs here.
 *
 * ⚠️ Important:
 * Until the localization API exists, only Ukrainian is active and no
 * published overrides are returned, so the bundled fallback is shown.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { DEFAULT_LOCALE } from "./locales";
import type { FlatMessages } from "./catalog";

/** Active interface locales. Stub: the registry is not connected yet. */
export async function loadActiveLocales(): Promise<readonly string[]> {
  return [DEFAULT_LOCALE];
}

/** Published overrides for a locale. Stub: returns none yet. */
export async function loadPublishedMessages(
  locale: string,
): Promise<FlatMessages> {
  void locale;
  return {};
}
