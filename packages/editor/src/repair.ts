/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Platform
 * 📄 File: packages/editor/src/repair.ts
 *
 * 🎯 Purpose:
 * Brings a stored or pasted document back to what its profile accepts.
 *
 * 🧠 Responsibilities:
 * • drops marks the profile does not allow (for example pasted underline);
 * • drops text-style values outside the offered colours and sizes;
 * • removes empty text nodes left behind by paste or deletion.
 *
 * ⚠️ Important:
 * This is lossless for presentation only; text is never changed. The API
 * still validates every document; this only keeps saved drafts publishable.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import {
  type EditorDocument,
  type EditorMark,
  type EditorNode,
} from "./document";
import { EDITOR_FONT_SIZES } from "./validation";
import { getEditorProfileDefinition } from "./profiles";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function repairMarks(
  marks: readonly EditorMark[],
  allowed: readonly string[],
): EditorMark[] {
  const kept: EditorMark[] = [];
  for (const mark of marks) {
    if (!allowed.includes(mark.type)) continue;
    if (mark.type !== "textStyle") {
      kept.push(mark);
      continue;
    }
    const attrs: Record<string, unknown> = {};
    const color = mark.attrs?.color;
    const fontSize = mark.attrs?.fontSize;
    if (typeof color === "string" && HEX_COLOR.test(color)) attrs.color = color;
    if (
      typeof fontSize === "string" &&
      (EDITOR_FONT_SIZES as readonly string[]).includes(fontSize)
    ) {
      attrs.fontSize = fontSize;
    }
    // A text style with nothing left is not a style at all.
    if (Object.keys(attrs).length) kept.push({ type: mark.type, attrs });
  }
  return kept;
}

function repairNode(node: EditorNode, allowed: readonly string[]): EditorNode | null {
  if (node.type === "text") {
    if (typeof node.text !== "string" || node.text.length === 0) return null;
    const marks = repairMarks(node.marks ?? [], allowed);
    const next: EditorNode = { ...node };
    if (marks.length) next.marks = marks;
    else delete next.marks;
    return next;
  }
  const next: EditorNode = { ...node };
  if (node.content) {
    next.content = node.content
      .map((child) => repairNode(child, allowed))
      .filter((child): child is EditorNode => child !== null);
  }
  return next;
}

/** The document with everything its profile does not accept removed. */
export function repairEditorDocument(
  document: EditorDocument,
): EditorDocument {
  const { allowedMarks } = getEditorProfileDefinition(document.profile);
  const content = repairNode(document.content, allowedMarks);
  return {
    ...document,
    content: (content ?? { type: "doc", content: [] }) as EditorDocument["content"],
  };
}
