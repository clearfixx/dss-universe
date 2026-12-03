/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/heading-anchor.ts
 *
 * 🎯 Purpose:
 * Stable anchors for headings, so a contents list can link to them.
 *
 * ⚠️ Important:
 * The anchor comes from the heading text, not its position, because News
 * renders documents in fragments and positions restart in each fragment.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

const MAX_LENGTH = 60;

/** Lowercase letters and digits of every script, joined by hyphens. */
export function headingSlug(text: string): string {
  return text
    .toLocaleLowerCase("uk-UA")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_LENGTH);
}

/** The anchor for a heading; repeated headings get a numeric suffix. */
export function headingAnchor(text: string, seen: Map<string, number>): string {
  const base = `section-${headingSlug(text) || "heading"}`;
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}
