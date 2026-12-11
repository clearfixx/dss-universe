/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/message-tree.ts
 *
 * 🎯 Purpose:
 * Converts flat message keys into a nested tree without ever throwing. Keys that
 * collide (one key is a prefix of another, e.g. "a" and "a.b") are skipped
 * deterministically so a bad catalog cannot break server rendering.
 *
 * ⚠️ Important:
 * Sorted order decides the winner: the shorter key is kept, the longer one that
 * would pass through it is skipped. Null-prototype objects prevent prototype
 * pollution through keys such as "__proto__".
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export type MessageTree = { [key: string]: unknown };

/**
 * Plain objects are used on purpose: the payload crosses the Server to Client
 * boundary, which rejects null-prototype objects. Prototype safety is kept by
 * refusing these segment names and checking own properties only.
 */
const RESERVED_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);

function hasOwn(node: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(node, key);
}

export type NestResult = {
  tree: MessageTree;
  /** Keys that were placed in the tree. */
  accepted: string[];
  /** Keys skipped because of a collision or an invalid path. */
  skipped: string[];
};

function isLeafString(value: unknown): value is string {
  return typeof value === "string";
}

export function nestMessagesSafely(
  flat: Readonly<Record<string, string>>,
): NestResult {
  const tree: MessageTree = {};
  const accepted: string[] = [];
  const skipped: string[] = [];
  const keys = Object.keys(flat).sort();

  for (const key of keys) {
    const text = flat[key];
    const parts = key.split(".");
    if (
      parts.some((part) => part.length === 0 || RESERVED_SEGMENTS.has(part)) ||
      !isLeafString(text)
    ) {
      skipped.push(key);
      continue;
    }
    let node: MessageTree = tree;
    let collided = false;
    for (const part of parts.slice(0, -1)) {
      if (!hasOwn(node, part)) {
        const created: MessageTree = {};
        node[part] = created;
        node = created;
      } else if (typeof node[part] === "object" && node[part] !== null) {
        node = node[part] as MessageTree;
      } else {
        collided = true;
        break;
      }
    }
    const leaf = parts[parts.length - 1];
    if (collided || hasOwn(node, leaf)) {
      skipped.push(key);
      continue;
    }
    node[leaf] = text;
    accepted.push(key);
  }
  return { tree, accepted, skipped };
}
