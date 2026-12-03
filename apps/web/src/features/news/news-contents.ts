/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/web/src/features/news/news-contents.ts
 *
 * 🎯 Purpose:
 * The contents list of a News article: manual entries when the author made
 * them, otherwise the article's own level-2 and level-3 headings.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { headingAnchor } from "@/features/editor/heading-anchor";

export type ContentsEntry = { title: string; target: string };
export type ContentsLink = { title: string; anchor: string };

type Node = { type?: string; text?: string; content?: Node[]; attrs?: Record<string, unknown> };

export function plainText(node: Node | undefined): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  return (node.content ?? []).map(plainText).join("");
}

/** Level-2 and level-3 headings of a document, in order. */
export function documentHeadings(documentJson: string): ContentsEntry[] {
  const found: ContentsEntry[] = [];
  const visit = (node: Node) => {
    if (node.type === "heading") {
      const level = Number(node.attrs?.level ?? 2);
      const title = plainText(node).trim();
      if (title && (level === 2 || level === 3)) found.push({ title, target: title });
    }
    node.content?.forEach(visit);
  };
  try {
    const parsed = JSON.parse(documentJson) as { content?: Node };
    if (parsed.content) visit(parsed.content);
  } catch {
    // A damaged document has no contents to offer.
  }
  return found;
}

/** The links a reader sees: manual entries when present, else the headings. */
export function contentsLinks(
  manual: ContentsEntry[] | undefined,
  documentJson: string,
): ContentsLink[] {
  const seen = new Map<string, number>();
  const headings = documentHeadings(documentJson);
  const source = manual && manual.length ? manual : headings;
  return source.map((entry) => ({
    title: entry.title,
    anchor: headingAnchor(entry.target, seen),
  }));
}

/** Manual entries saved in the template, if any. */
export function manualContents(templateDataJson: string): ContentsEntry[] {
  try {
    const parsed = JSON.parse(templateDataJson) as { toc?: unknown };
    if (!Array.isArray(parsed.toc)) return [];
    return parsed.toc.flatMap((entry: unknown) => {
      const item = entry as Partial<ContentsEntry>;
      return typeof item.title === "string" && typeof item.target === "string"
        ? [{ title: item.title, target: item.target }]
        : [];
    });
  } catch {
    return [];
  }
}
