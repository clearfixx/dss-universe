/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/dss-translator.ts
 *
 * 🎯 Purpose:
 * Locale-aware translator. Each message is formatted by the next-intl translator of
 * its actual locale (its catalog source), so a Ukrainian fallback inside an English
 * page keeps Ukrainian plural and number rules. The interface locale is not changed.
 *
 * ⚠️ Important:
 * • Only the standard next-intl translator (createTranslator) is used. No own ICU engine.
 * • Messages are partitioned by source locale: every key appears once, so the
 *   payload does not duplicate the catalog.
 * • The same code runs on the server and in the browser, so the output is identical
 *   and hydration matches.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createTranslator } from "next-intl";

import { nestMessagesSafely, type MessageTree } from "./message-tree";

/** Serializable runtime payload passed from the server to the client. */
export type DssPayload = {
  locale: string;
  timeZone: string;
  /** Source locale -> nested messages that come from that locale only. */
  partitions: Record<string, MessageTree>;
  /** Flat message key -> source locale. */
  sources: Record<string, string>;
};

export type DssMessageInput = {
  /** Flat messages with their resolved text. */
  messages: Readonly<Record<string, string>>;
  /** Flat message key -> the locale the text came from. */
  sources: Readonly<Record<string, string>>;
};

export type DssValues = Record<string, unknown>;
export type DssTranslate = (key: string, values?: DssValues) => string;

/** Builds the payload. Keys that cannot be nested are dropped, never thrown. */
export function buildDssPayload(
  locale: string,
  timeZone: string,
  input: DssMessageInput,
): DssPayload {
  const { accepted } = nestMessagesSafely(input.messages);
  const acceptedSet = new Set(accepted);
  const partitions: Record<string, MessageTree> = {};
  const sources: Record<string, string> = {};

  const bySource = new Map<string, Record<string, string>>();
  for (const key of accepted) {
    const source = input.sources[key];
    if (typeof source !== "string" || !acceptedSet.has(key)) continue;
    sources[key] = source;
    const group: Record<string, string> = bySource.get(source) ?? {};
    group[key] = input.messages[key];
    bySource.set(source, group);
  }
  for (const [source, flat] of bySource) {
    partitions[source] = nestMessagesSafely(flat).tree;
  }
  return { locale, timeZone, partitions, sources };
}

/** One next-intl translator per source locale, created once per payload. */
export function createDssTranslator(payload: DssPayload): {
  t: DssTranslate;
  scope(namespace: string): DssTranslate;
} {
  const translators = new Map<
    string,
    (key: string, values?: DssValues) => string
  >();
  for (const [locale, messages] of Object.entries(payload.partitions)) {
    translators.set(
      locale,
      createTranslator({
        locale,
        messages,
        timeZone: payload.timeZone,
        // Missing key handler: render the key itself and log only the error code.
        // The message text is never logged.
        getMessageFallback: ({ namespace, key }) =>
          namespace === undefined ? key : `${namespace}.${key}`,
        onError: (error) => {
          console.warn(
            `[i18n] message error: ${String((error as { code?: unknown }).code ?? "unknown")}`,
          );
        },
      }) as unknown as (key: string, values?: DssValues) => string,
    );
  }

  const t: DssTranslate = (key, values) => {
    const source = payload.sources[key];
    const translator =
      source === undefined ? undefined : translators.get(source);
    if (translator === undefined) return key;
    return translator(key, values);
  };

  return {
    t,
    scope: (namespace) => (key, values) => t(`${namespace}.${key}`, values),
  };
}
