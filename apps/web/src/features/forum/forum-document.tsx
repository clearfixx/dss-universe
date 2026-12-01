/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-document.tsx
 *
 * 🎯 Purpose:
 * Renders a forum post's viewer-safe Editor document.
 *
 * ⚠️ Important:
 * The API already removed what the viewer may not read: a locked hidden block
 * arrives as an empty `contentGate` node and is shown as a lock card.
 * Attached files, locked or not, belong to the block under the post. Ordinary
 * blocks use the shared editor document view; quotes fold after ten lines.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { LockKeyhole } from "lucide-react";

import {
  EditorDocumentView,
  type QuoteRenderer,
} from "@/features/editor/editor-document-view";

import { forumFileUrl } from "./forum-file-url";
import { ForumGateNotice } from "./forum-gate-notice";
import { ForumQuoteBlock } from "./forum-quote-block";

type Node = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
};
type Document = { content?: Node };

/** Attached files, at any depth, are listed under the post instead. */
function withoutAttachments(nodes: Node[]): Node[] {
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

/** The shared view walks an envelope, so each run becomes its own document. */
function chunk(nodes: Node[]): string {
  return JSON.stringify({ content: { type: "doc", content: nodes } });
}

const quote: QuoteRenderer = (node, children, key) => {
  const { quoteAuthor, quoteNumber, quotePostId } = node.attrs ?? {};
  return (
    <ForumQuoteBlock
      key={key}
      author={typeof quoteAuthor === "string" ? quoteAuthor : undefined}
      number={typeof quoteNumber === "number" ? quoteNumber : undefined}
      postId={
        typeof quotePostId === "string" && /^[\w-]+$/.test(quotePostId)
          ? quotePostId
          : undefined
      }
    >
      {children}
    </ForumQuoteBlock>
  );
};

export function ForumDocument({
  documentJson,
  files = [],
}: {
  documentJson: string;
  /** The post's files, for pictures placed in the text. */
  files?: ReadonlyArray<{
    mediaId: string;
    attached: boolean;
    previewUrl?: string | null;
  }>;
}) {
  const fileUrl = (mediaId: string) => {
    const path = files.find((file) => file.mediaId === mediaId)?.previewUrl;
    return path ? forumFileUrl(path) : null;
  };
  const view = (nodes: Node[]) => (
    <div className="space-y-4">
      <EditorDocumentView
        documentJson={chunk(nodes)}
        fileUrl={fileUrl}
        quote={quote}
      />
    </div>
  );
  let document: Document;
  try {
    document = JSON.parse(documentJson) as Document;
  } catch {
    return null;
  }
  const blocks = withoutAttachments(document.content?.content ?? []);
  const parts: Array<{ key: string; gate?: Node; nodes?: Node[] }> = [];
  let run: Node[] = [];
  blocks.forEach((node, index) => {
    if (node.type === "contentGate") {
      if (run.length) parts.push({ key: `r${index}`, nodes: run });
      run = [];
      parts.push({ key: `g${index}`, gate: node });
    } else run.push(node);
  });
  if (run.length) parts.push({ key: "rEnd", nodes: run });

  return (
    <div className="space-y-4 text-[15px] leading-7 text-slate-200 [&_a]:text-violet-300">
      {parts.map((part) =>
        part.gate ? (
          part.gate.content?.length ? (
            <section
              key={part.key}
              className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-4"
              aria-label="Прихований блок (відкрито)"
            >
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-300">
                <LockKeyhole className="size-3.5" aria-hidden="true" />
                Прихований блок
              </p>
              {view(part.gate.content)}
            </section>
          ) : (
            <div
              key={part.key}
              className="flex items-start gap-3 rounded-xl border border-dashed border-white/15 bg-white/5 p-4 text-sm text-slate-400"
            >
              <LockKeyhole
                className="mt-0.5 size-5 shrink-0 text-violet-300"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-200">
                  Прихований контент.
                </p>
                <ForumGateNotice
                  gateId={
                    typeof part.gate.attrs?.gateId === "string"
                      ? part.gate.attrs.gateId
                      : null
                  }
                />
              </div>
            </div>
          )
        ) : (
          <div key={part.key}>{view(part.nodes ?? [])}</div>
        ),
      )}
    </div>
  );
}
