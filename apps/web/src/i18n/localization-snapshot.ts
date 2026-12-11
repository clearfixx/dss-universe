/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-snapshot.ts
 *
 * 🎯 Purpose:
 * Typed catalog snapshot and strict validation of the API response before it
 * can reach the cache or the message dictionary.
 *
 * ⚠️ Important:
 * • A structurally malformed response (wrong locale, invalid version, bad
 *   shape, duplicate keys) is rejected as a whole.
 * • An individual message with an unsafe key or invalid ICU is skipped and
 *   counted; the rest of the snapshot is still used.
 * • Translation text never appears in errors or logs, only keys and reasons.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  DEFAULT_LOCALE,
  SYSTEM_MESSAGES_UK,
  isValidMessageKey,
  normalizeLocaleCode,
  validateSourceMessage,
  validateTranslation,
  type FlatMessages,
} from "@dss/localization";

/** Catalog snapshot: locale, version and messages read together. */
export type CatalogSnapshot = {
  readonly locale: string;
  readonly version: number;
  readonly messages: FlatMessages;
};

export type SnapshotIssue =
  | "malformed"
  | "wrong-locale"
  | "invalid-version"
  | "duplicate-key";

export class MalformedSnapshotError extends Error {
  constructor(readonly issue: SnapshotIssue) {
    super(`Localization snapshot rejected: ${issue}`);
    this.name = "MalformedSnapshotError";
  }
}

export type ValidatedSnapshot = {
  snapshot: CatalogSnapshot;
  skipped: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function messageIsSafe(key: string, value: string): boolean {
  const bundled = Object.prototype.hasOwnProperty.call(SYSTEM_MESSAGES_UK, key)
    ? SYSTEM_MESSAGES_UK[key]
    : undefined;
  // Bundled keys are checked against their source; other keys must at least
  // be valid ICU without markup (the API already checked the source).
  return bundled !== undefined
    ? validateTranslation(bundled, value).ok
    : validateSourceMessage(value).ok;
}

/**
 * Validates a raw API response for the requested locale. The result uses a
 * null-prototype dictionary so keys such as `__proto__` cannot pollute it.
 */
export function validateCatalogSnapshot(
  raw: unknown,
  requestedLocale: string,
): ValidatedSnapshot {
  if (!isRecord(raw)) throw new MalformedSnapshotError("malformed");

  const expected = normalizeLocaleCode(requestedLocale);
  const locale = normalizeLocaleCode(raw.locale);
  if (expected === null || locale === null || locale !== expected) {
    throw new MalformedSnapshotError("wrong-locale");
  }

  const version = raw.version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw new MalformedSnapshotError("invalid-version");
  }

  if (!Array.isArray(raw.messages))
    throw new MalformedSnapshotError("malformed");

  const messages: FlatMessages = Object.create(null) as FlatMessages;
  let skipped = 0;
  for (const entry of raw.messages) {
    if (!isRecord(entry)) {
      skipped += 1;
      continue;
    }
    const { key, value } = entry;
    if (typeof key !== "string" || typeof value !== "string") {
      skipped += 1;
      continue;
    }
    if (!isValidMessageKey(key) || !messageIsSafe(key, value)) {
      skipped += 1;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(messages, key)) {
      // Ambiguous catalog: refuse the whole snapshot rather than pick one.
      throw new MalformedSnapshotError("duplicate-key");
    }
    messages[key] = value;
  }

  return { snapshot: { locale: expected, version, messages }, skipped };
}

/** Where each resolved message text comes from, for later formatting (LOC-03F). */
export type MessageSource = { readonly key: string; readonly locale: string };

export type ResolvedMessages = {
  messages: FlatMessages;
  sources: Record<string, string>;
};

/**
 * Priority per key (LOC-03 spec, section 2):
 *   1. valid published translation in the selected locale,
 *   2. valid published Ukrainian translation,
 *   3. bundled Ukrainian source (only for keys of the bundled registry).
 * The key set is the union of bundled keys and published keys, so custom keys
 * are rendered too. A published key without any Ukrainian or bundled text is
 * still served from its selected or published Ukrainian layer.
 * The actual locale of every message is kept in `sources`.
 */
export function resolveMessages(
  selected: CatalogSnapshot | null,
  ukrainian: CatalogSnapshot | null,
): ResolvedMessages {
  const messages: FlatMessages = Object.create(null) as FlatMessages;
  const sources: Record<string, string> = Object.create(null) as Record<
    string,
    string
  >;
  const layers: CatalogSnapshot[] = [];
  if (selected && selected.locale !== DEFAULT_LOCALE) layers.push(selected);
  if (ukrainian) layers.push(ukrainian);

  const keys = new Set<string>(Object.keys(SYSTEM_MESSAGES_UK));
  for (const layer of layers) {
    for (const key of Object.keys(layer.messages)) keys.add(key);
  }

  for (const key of keys) {
    const layer = layers.find((candidate) =>
      Object.prototype.hasOwnProperty.call(candidate.messages, key),
    );
    if (layer) {
      messages[key] = layer.messages[key];
      sources[key] = layer.locale;
    } else if (Object.prototype.hasOwnProperty.call(SYSTEM_MESSAGES_UK, key)) {
      messages[key] = SYSTEM_MESSAGES_UK[key];
      sources[key] = DEFAULT_LOCALE;
    }
  }
  return { messages, sources };
}
