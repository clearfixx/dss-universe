/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Newsroom
 * 📄 File: apps/web/src/features/newsroom/news-short-text.ts
 *
 * 🎯 Purpose:
 * Plain-text summary and starting document for the short-text editor.
 *
 * ⚠️ Important:
 * The API derives the stored plain text from the rich document; this copy
 * only keeps the form's length hint and legacy plain text honest.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  createEmptyEditorDocument,
  repairEditorDocument,
  type EditorDocument,
} from "@dss/editor";

type Node = { type?: string; text?: string; content?: Node[] };

/** Text of every block, one block per line. */
export function documentPlainText(node: Node | undefined): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  const blocks = (node.content ?? []).map((child) => documentPlainText(child));
  return blocks.join(childSeparator(node)).trim();
}

function childSeparator(node: Node): string {
  return node.type === "doc" || node.type === "bulletList" || node.type === "orderedList"
    ? "\n"
    : "";
}

/** The editor's starting document: the saved rich one, or legacy plain text. */
export function initialShortDocument(
  documentJson: string | null | undefined,
  plainText: string,
): EditorDocument {
  if (documentJson) {
    try {
      return repairEditorDocument(JSON.parse(documentJson) as EditorDocument);
    } catch {
      // A damaged stored document falls back to the plain text below.
    }
  }
  const empty = createEmptyEditorDocument("NEWS");
  if (!plainText.trim()) return empty;
  return {
    ...empty,
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: plainText }],
        },
      ],
    },
  };
}
