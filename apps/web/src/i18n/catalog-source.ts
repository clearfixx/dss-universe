/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog-source.ts
 *
 * 🎯 Purpose:
 * Production wiring of the localization gateway to the public GraphQL contract
 * through the existing Apollo RSC client.
 *
 * ⚠️ Important:
 * • One gateway per server process; each page render gets its own time budget.
 * • Failures propagate to the caller, which falls back to Ukrainian.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { getClient } from "@/lib/apollo/rsc-client";

import { type Budget, LocalizationGateway } from "./localization-gateway";
import { createApolloTransport } from "./localization-transport";
import type { CatalogSnapshot } from "./localization-snapshot";

export const LOCALIZATION_REQUEST_TIMEOUT_MS = 2000;
export const LOCALIZATION_TOTAL_BUDGET_MS = 3000;
export const LOCALIZATION_CACHE_TTL_MS = 60_000;
export const LOCALIZATION_MAX_STALE_MS = 300_000;

const gateway = new LocalizationGateway({
  transport: createApolloTransport(() => getClient()),
  requestTimeoutMs: LOCALIZATION_REQUEST_TIMEOUT_MS,
  totalBudgetMs: LOCALIZATION_TOTAL_BUDGET_MS,
  ttlMs: LOCALIZATION_CACHE_TTL_MS,
  maxStaleMs: LOCALIZATION_MAX_STALE_MS,
});

export type PageLocalization = {
  activeLocales(): Promise<string[]>;
  catalog(locale: string): Promise<CatalogSnapshot>;
};

/** Localization reads for one page render, sharing one time budget. */
export function createPageLocalization(
  source: LocalizationGateway = gateway,
): PageLocalization {
  const budget: Budget = source.newBudget();
  return {
    activeLocales: () => source.activeLocales(budget),
    catalog: (locale) => source.catalog(locale, budget),
  };
}
