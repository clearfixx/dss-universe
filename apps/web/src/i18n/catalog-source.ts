/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog-source.ts
 *
 * 🎯 Purpose:
 * Production wiring of the localization gateway to the public GraphQL contract.
 *
 * ⚠️ Important:
 * One gateway per server process. Each page render gets its own time budget.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { getClient } from "@/lib/apollo/rsc-client";

import { LocalizationGateway, type Budget } from "./localization-gateway";
import { createApolloTransport } from "./localization-transport";
import type { CatalogSnapshot } from "./localization-snapshot";

export const LOCALIZATION_REQUEST_TIMEOUT_MS = 2000;
export const LOCALIZATION_TOTAL_BUDGET_MS = 3000;
export const LOCALIZATION_CACHE_TTL_MS = 60_000;
export const LOCALIZATION_MAX_STALE_MS = 300_000;

const gateway = new LocalizationGateway({
  transport: createApolloTransport(() => getClient()),
  requestTimeoutMs: LOCALIZATION_REQUEST_TIMEOUT_MS,
  ttlMs: LOCALIZATION_CACHE_TTL_MS,
  maxStaleMs: LOCALIZATION_MAX_STALE_MS,
});

export type ActiveLocaleRead = { codes: string[]; confirmed: boolean };

export type PageLocalization = {
  activeLocales(): Promise<ActiveLocaleRead>;
  /** Authoritative read for decisions that must not use stale data. */
  activeLocalesAuthoritative(): Promise<ActiveLocaleRead>;
  catalog(locale: string): Promise<CatalogSnapshot>;
};

/** Localization reads for one page render. They share one time budget. */
export function createPageLocalization(
  source: LocalizationGateway = gateway,
  totalBudgetMs: number = LOCALIZATION_TOTAL_BUDGET_MS,
): PageLocalization {
  const budget: Budget = source.newBudget(totalBudgetMs);
  return {
    activeLocales: () => source.activeLocales(budget),
    activeLocalesAuthoritative: () =>
      source.activeLocales(budget, { authoritative: true }),
    catalog: (locale) => source.catalog(locale, budget),
  };
}
