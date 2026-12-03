/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-file-gates.tsx
 *
 * 🎯 Purpose:
 * Lists the document's attached files under the editor so the author can set
 * or clear each file's own hidden-content conditions (owner 2026-11-29).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { LockKeyhole, LockKeyholeOpen, Trash2 } from "lucide-react";
import type { EditorNode } from "@dss/editor";

export type EditorAttachedFile = Readonly<{
  /** Position among the document's attachments. */
  index: number;
  label: string;
  hidden: boolean;
}>;

export function editorAttachedFiles(root: EditorNode): EditorAttachedFile[] {
  const files: EditorAttachedFile[] = [];
  const visit = (node: EditorNode): void => {
    if (node.type === "attachment") {
      const label = node.attrs?.label;
      files.push({
        index: files.length,
        label: typeof label === "string" && label ? label : "Файл",
        hidden: typeof node.attrs?.gateId === "string",
      });
    }
    node.content?.forEach(visit);
  };
  visit(root);
  return files;
}

export function EditorFileGates({
  files,
  canHide,
  onHide,
  onReveal,
  onRemove,
}: {
  files: readonly EditorAttachedFile[];
  /** Hidden-content conditions are offered only where the author may use them. */
  canHide: boolean;
  onHide: (index: number) => void;
  onReveal: (index: number) => void;
  /** Deletes the file from the text; offered to every author who can edit. */
  onRemove: (index: number) => void;
}) {
  if (!files.length) return null;
  const button =
    "inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2 py-1 text-xs text-slate-200 hover:border-violet-400/40";
  return (
    <ul
      aria-label="Приховування вкладених файлів"
      className="space-y-1 border-t border-white/10 px-3 py-2"
    >
      {files.map((file) => (
        <li key={file.index} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 break-all text-sm text-slate-200">
            {file.label}
            {file.hidden ? (
              <span className="ml-2 text-xs text-violet-300">
                прихований за умовами
              </span>
            ) : null}
          </span>
          {canHide ? (
            <button
              type="button"
              className={button}
              onClick={() => onHide(file.index)}
            >
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              {file.hidden ? "Змінити умови" : "Приховати файл"}
            </button>
          ) : null}
          {canHide && file.hidden ? (
            <button
              type="button"
              className={button}
              onClick={() => onReveal(file.index)}
            >
              <LockKeyholeOpen className="size-3.5" aria-hidden="true" />
              Прибрати умови
            </button>
          ) : null}
          <button
            type="button"
            className={button}
            onClick={() => onRemove(file.index)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Видалити файл
          </button>
        </li>
      ))}
    </ul>
  );
}
