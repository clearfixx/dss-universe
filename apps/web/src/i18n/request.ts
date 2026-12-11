/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/request.ts
 *
 * 🎯 Purpose:
 * next-intl request configuration. Carries the locale and the display time zone.
 * Message text is carried by the DSS runtime (dss-runtime.server.ts), not here.
 *
 * ⚠️ Important:
 * • timeZone is pinned to UTC (hydration). The display time zone is an owner decision.
 * • messages is empty on purpose: the catalog is not duplicated in two places.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { getRequestConfig } from "next-intl/server";

import { getDssRuntime } from "./dss-runtime.server";

export default getRequestConfig(async () => {
  const runtime = await getDssRuntime();
  return {
    locale: runtime.locale,
    messages: {},
    timeZone: runtime.timeZone,
  };
});
