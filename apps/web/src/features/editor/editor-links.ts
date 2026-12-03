/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-links.ts
 *
 * 🎯 Purpose:
 * News link rules: external links leave through /go with nofollow/noindex,
 * and raw URLs typed as plain text are replaced by a removal notice.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

export const LINK_REMOVED_TEXT = "[посилання видалене]";
export const LINK_REL = "nofollow noindex";

const ABSOLUTE_HTTP = /^https?:\/\//i;
const RAW_URL_PATTERN = "(?:https?:\\/\\/|www\\.)\\S+";

/** External targets go through our own /go page; site paths stay as they are. */
export function goHref(url: string): string {
  return `/go?url=${encodeURIComponent(url)}`;
}

/** The href an author's input becomes, or null when it is not a usable link. */
export function linkHrefFromInput(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const withScheme = /^www\./i.test(value) ? `https://${value}` : value;
  if (ABSOLUTE_HTTP.test(withScheme)) {
    try {
      new URL(withScheme);
    } catch {
      return null;
    }
    return goHref(withScheme);
  }
  if (/^\/(?!\/)/.test(withScheme)) return withScheme;
  return null;
}

/**
 * Keeps News links on /go and strips raw URLs from plain text. Returns how
 * many places changed; a second pass over a clean document changes nothing.
 */
export function sanitizeNewsLinks(editor: Editor): number {
  const { state } = editor;
  const { schema } = state;
  const linkType = schema.marks.link;
  const tr = state.tr;
  let changes = 0;

  const textNodes: Array<{ node: Node; pos: number }> = [];
  state.doc.descendants((node, pos) => {
    if (node.isText) textNodes.push({ node, pos });
  });

  // Walk backwards so earlier positions stay valid while we edit.
  for (const { node, pos } of textNodes.reverse()) {
    const linkMark = node.marks.find((mark) => mark.type === linkType);
    if (!linkMark) {
      const text = node.text ?? "";
      const rawUrl = new RegExp(RAW_URL_PATTERN, "i");
      if (rawUrl.test(text)) {
        const replaced = text.replace(
          new RegExp(RAW_URL_PATTERN, "gi"),
          LINK_REMOVED_TEXT,
        );
        tr.replaceWith(
          pos,
          pos + node.nodeSize,
          schema.text(replaced, node.marks),
        );
        changes += 1;
      }
      continue;
    }
    const href = String(linkMark.attrs.href ?? "");
    const isExternal = ABSOLUTE_HTTP.test(href);
    if (!isExternal && linkMark.attrs.rel === LINK_REL) continue;
    const nextMark = linkType.create({
      ...linkMark.attrs,
      href: isExternal ? goHref(href) : href,
      rel: LINK_REL,
    });
    const to = pos + node.nodeSize;
    tr.removeMark(pos, to, linkType);
    tr.addMark(pos, to, nextMark);
    changes += 1;
  }

  if (changes > 0) editor.view.dispatch(tr);
  return changes;
}
