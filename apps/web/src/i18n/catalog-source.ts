/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog-source.ts
 *
 * 🎯 Purpose:
 * Reads active locales and published translations from the Localization
 * Registry public GraphQL contract (`localizationActiveLocales`,
 * `localizationCatalog`).
 *
 * 🧠 Responsibilities:
 * • canonicalizes locale codes and keeps only valid entries;
 * • rejects malformed responses instead of rendering them;
 * • bounds each request with a timeout so the API cannot block a page.
 *
 * ⚠️ Important:
 * • Failures throw; the request config turns them into the Ukrainian fallback.
 * • Translation text is never logged; only counts and keys are.
 * • No cache yet: caching and invalidation are LOC-03E.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import {
  DEFAULT_LOCALE,
  normalizeLocaleCode,
  type FlatMessages,
} from "@dss/localization";

import {
  LocalizationActiveLocalesDocument,
  LocalizationCatalogDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

/** Upper bound for one localization request. Pages never wait longer. */
export const LOCALIZATION_REQUEST_TIMEOUT_MS = 2000;

function requestContext() {
  return {
    fetchOptions: {
      signal: AbortSignal.timeout(LOCALIZATION_REQUEST_TIMEOUT_MS),
    },
  };
}

/**
 * Keeps canonical, unique codes and always includes the Ukrainian default.
 * Invalid codes are dropped rather than trusted.
 */
export function toActiveLocaleCodes(
  rows: ReadonlyArray<{ code: string }> | null | undefined,
): string[] {
  const codes = new Set<string>([DEFAULT_LOCALE]);
  for (const row of rows ?? []) {
    const canonical = normalizeLocaleCode(row.code);
    if (canonical !== null) codes.add(canonical);
  }
  return [...codes];
}

/**
 * Converts the published message list into the flat map the shared
 * `buildCatalog` expects. Entries without a string key and value are skipped.
 */
export function toFlatMessages(
  messages: ReadonlyArray<{ key: unknown; value: unknown }> | null | undefined,
): FlatMessages {
  const flat: FlatMessages = {};
  for (const entry of messages ?? []) {
    if (typeof entry.key === "string" && typeof entry.value === "string") {
      flat[entry.key] = entry.value;
    }
  }
  return flat;
}

/** Active interface locales, canonical and always including `uk`. */
export async function loadActiveLocales(): Promise<readonly string[]> {
  const result = await getClient().query({
    query: LocalizationActiveLocalesDocument,
    fetchPolicy: "no-cache",
    context: requestContext(),
  });
  return toActiveLocaleCodes(result.data?.localizationActiveLocales);
}

/**
 * Published messages of one active locale. The API returns NOT_FOUND for a
 * disabled or unknown locale; that error propagates and the caller falls back.
 */
export async function loadPublishedMessages(
  locale: string,
): Promise<FlatMessages> {
  const result = await getClient().query({
    query: LocalizationCatalogDocument,
    variables: { locale },
    fetchPolicy: "no-cache",
    context: requestContext(),
  });
  const catalog = result.data?.localizationCatalog;
  if (!catalog) throw new Error("localization catalog is empty");
  return toFlatMessages(catalog.messages);
}
