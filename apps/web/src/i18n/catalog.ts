/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog.ts
 *
 * 🎯 Purpose:
 * Pure helpers that merge published translations over the bundled
 * Ukrainian fallback and convert flat keys into next-intl messages.
 *
 * 🧠 Responsibilities:
 * • uses a published value only when it is non-empty and keeps every
 *   placeholder of the fallback text;
 * • otherwise keeps the Ukrainian fallback;
 * • converts `auth.login.submit` keys into nested message objects.
 *
 * ⚠️ Important:
 * A broken translation must never break a page: it is ignored.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export type FlatMessages = Record<string, string>;
export type NestedMessages = { [key: string]: string | NestedMessages };

const PLACEHOLDER_PATTERN = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

export function extractPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]);
}

function hasAllPlaceholders(fallback: string, candidate: string): boolean {
  const required = new Set(extractPlaceholders(fallback));
  const present = new Set(extractPlaceholders(candidate));
  return [...required].every((name) => present.has(name));
}

/**
 * Returns one value per fallback key. A published value replaces the
 * fallback only when it is non-blank and keeps the fallback placeholders.
 */
export function mergePublishedMessages(
  fallback: FlatMessages,
  published: FlatMessages,
): FlatMessages {
  const merged: FlatMessages = {};
  for (const [key, fallbackText] of Object.entries(fallback)) {
    const candidate = published[key];
    const usable =
      typeof candidate === "string" &&
      candidate.trim().length > 0 &&
      hasAllPlaceholders(fallbackText, candidate);
    merged[key] = usable ? candidate : fallbackText;
  }
  return merged;
}

/**
 * Converts `{ "a.b.c": "x" }` into `{ a: { b: { c: "x" } } }`.
 * Throws when one key would be both a value and a namespace.
 */
export function unflattenMessages(flat: FlatMessages): NestedMessages {
  const root: NestedMessages = {};
  for (const [key, text] of Object.entries(flat)) {
    const parts = key.split(".");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      const next = node[part] ?? {};
      if (typeof next === "string") {
        throw new Error(`Message key conflict at "${key}"`);
      }
      node[part] = next;
      node = next;
    }
    const leaf = parts[parts.length - 1];
    if (typeof node[leaf] === "object") {
      throw new Error(`Message key conflict at "${key}"`);
    }
    node[leaf] = text;
  }
  return root;
}
