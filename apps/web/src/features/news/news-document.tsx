/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/web/src/features/news/news-document.tsx
 *
 * 🎯 Purpose:
 * Renders a public News body with the shared editor view.
 *
 * 🧠 Responsibilities:
 * • shows every block the editor can produce (tables, spoilers, colours);
 * • moves attached files out of the text, to the block at the end;
 * • shows a locked hidden block as its conditions, never as its content.
 *
 * ⚠️ Important:
 * The API has already removed what the viewer may not read; this only
 * presents what arrived.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ReactNode } from "react";

import { EditorDocumentView } from "@/features/editor/editor-document-view";
import { ForumGateNotice } from "@/features/forum/forum-gate-notice";

type EditorNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  content?: EditorNode[];
};

/** The editor envelope or a bare root node; both are accepted. */
export function rootNode(parsed: unknown): EditorNode {
  if (
    parsed &&
    typeof parsed === "object" &&
    "content" in parsed &&
    parsed.content &&
    typeof parsed.content === "object" &&
    !Array.isArray(parsed.content)
  ) {
    return parsed.content as EditorNode;
  }
  return parsed as EditorNode;
}

/** Attached files leave the text; the file block at the end lists them. */
function withoutAttachments(nodes: EditorNode[]): EditorNode[] {
  return nodes.flatMap((node) =>
    node.type === "attachment"
      ? []
      : [
          node.content
            ? { ...node, content: withoutAttachments(node.content) }
            : node,
        ],
  );
}

function asDocument(nodes: EditorNode[]): string {
  return JSON.stringify({ content: { type: "doc", content: nodes } });
}

export function NewsDocument({ documentJson }: { documentJson: string }) {
  let root: EditorNode;
  try {
    root = rootNode(JSON.parse(documentJson));
  } catch {
    return <p>Не вдалося відобразити текст цієї новини.</p>;
  }
  const blocks = withoutAttachments(root.content ?? []);
  const parts: ReactNode[] = [];
  let run: EditorNode[] = [];
  const flush = (key: string) => {
    if (!run.length) return;
    parts.push(
      <EditorDocumentView
        key={key}
        documentJson={asDocument(run)}
        fileUrl={() => null}
      />,
    );
    run = [];
  };

  blocks.forEach((block, index) => {
    if (block.type !== "contentGate") {
      run.push(block);
      return;
    }
    flush(`text-${index}`);
    const inner = block.content ?? [];
    if (inner.length) {
      parts.push(
        <div key={`gate-${index}`} className="rounded-lg border border-border p-4">
          <EditorDocumentView
            documentJson={asDocument(inner)}
            fileUrl={() => null}
          />
        </div>,
      );
      return;
    }
    const gateId =
      typeof block.attrs?.gateId === "string" ? block.attrs.gateId : null;
    parts.push(
      <div
        key={`locked-${index}`}
        className="rounded-lg border border-dashed border-border p-4 text-sm"
      >
        <ForumGateNotice gateId={gateId} />
      </div>,
    );
  });
  flush("text-end");

  return (
    <div className="prose prose-invert max-w-none prose-headings:scroll-mt-24 prose-headings:text-foreground prose-p:leading-8 prose-p:text-foreground prose-a:text-link prose-blockquote:border-border prose-blockquote:text-foreground prose-pre:border prose-pre:border-border prose-pre:bg-background">
      {parts}
    </div>
  );
}
