/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-paste.ts
 *
 * 🎯 Purpose:
 * Strips presentation that pasted web pages bring with them.
 *
 * ⚠️ Important:
 * Only styling is removed; the text and its links stay. News accepts a
 * small set of styles, so pasted colours and odd sizes would block publishing.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

const STYLE_ATTRIBUTES = ["style", "class", "id"];
/** Tags whose only job is presentation: their text is kept. */
const UNWRAPPED_TAGS = "u, ins, mark, font, span";

export function sanitizePastedHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  parsed.querySelectorAll("script, style").forEach((node) => node.remove());
  parsed.querySelectorAll("*").forEach((element) => {
    for (const attribute of STYLE_ATTRIBUTES) element.removeAttribute(attribute);
  });
  parsed.querySelectorAll(UNWRAPPED_TAGS).forEach((element) => {
    element.replaceWith(...Array.from(element.childNodes));
  });
  return parsed.body.innerHTML;
}
