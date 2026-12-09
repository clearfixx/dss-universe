/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/catalog.ts
 *
 * 🎯 Purpose:
 * Builds the message catalog for next-intl: the bundled Ukrainian
 * fallback is the source of keys; published values replace it only
 * when they pass ICU validation.
 *
 * 🧠 Responsibilities:
 * • reads only own properties of the inputs (no inherited lookups);
 * • ignores published keys that the system registry does not know;
 * • rejects invalid translations per key without failing the catalog;
 * • converts flat keys into nested messages, rejecting key conflicts.
 *
 * ⚠️ Important:
 * A bad published value must never break a page. A bad bundled fallback
 * is a build defect and is asserted by tests, not hidden at runtime.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { validateTranslation } from "./icu";
import { isValidMessageKey } from "./message-keys";

export type FlatMessages = Record<string, string>;
export type NestedMessages = { [key: string]: string | NestedMessages };

export type RejectedTranslation = { key: string; reason: string };

export type CatalogBuild = {
  messages: NestedMessages;
  rejected: RejectedTranslation[];
};

function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

function defineValue(target: NestedMessages, key: string, value: unknown) {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function namespaceFor(node: NestedMessages, key: string): NestedMessages {
  if (!hasOwn(node, key)) {
    const created: NestedMessages = {};
    defineValue(node, key, created);
    return created;
  }
  const existing = node[key];
  if (typeof existing === "object" && existing !== null) {
    return existing;
  }
  throw new Error(`Message key conflict at "${key}"`);
}

/**
 * Converts `{ "a.b.c": "x" }` into `{ a: { b: { c: "x" } } }`.
 * Throws on an invalid key, a non-string value, or a key that would be
 * both a message and a namespace.
 */
export function unflattenMessages(flat: FlatMessages): NestedMessages {
  const root: NestedMessages = {};
  for (const key of Object.keys(flat)) {
    if (!isValidMessageKey(key)) {
      throw new Error(`Invalid message key "${key}"`);
    }
    const text: unknown = flat[key];
    if (typeof text !== "string") {
      throw new Error(`Message "${key}" must be a string`);
    }
    const parts = key.split(".");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      node = namespaceFor(node, part);
    }
    const leaf = parts[parts.length - 1];
    if (hasOwn(node, leaf)) {
      throw new Error(`Message key conflict at "${key}"`);
    }
    defineValue(node, leaf, text);
  }
  return root;
}

/**
 * Builds the catalog. Every bundled key is present in the result; a published
 * value is used only when it is a string that passes ICU validation.
 * Published keys outside the bundled registry are ignored.
 */
export function buildCatalog(
  fallback: FlatMessages,
  published: unknown,
): CatalogBuild {
  const rejected: RejectedTranslation[] = [];
  const merged: FlatMessages = {};
  const source: Record<string, unknown> =
    typeof published === "object" && published !== null
      ? (published as Record<string, unknown>)
      : {};

  for (const key of Object.keys(fallback)) {
    const fallbackText = fallback[key];
    if (!hasOwn(source, key)) {
      merged[key] = fallbackText;
      continue;
    }
    const candidate = source[key];
    if (typeof candidate !== "string" || candidate.trim().length === 0) {
      rejected.push({ key, reason: "value is blank or not a string" });
      merged[key] = fallbackText;
      continue;
    }
    const verdict = validateTranslation(fallbackText, candidate);
    if (verdict.ok) {
      merged[key] = candidate;
    } else {
      rejected.push({ key, reason: verdict.reason });
      merged[key] = fallbackText;
    }
  }

  return { messages: unflattenMessages(merged), rejected };
}
