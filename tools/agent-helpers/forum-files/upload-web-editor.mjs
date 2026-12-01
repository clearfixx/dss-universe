// One-off edit: Ukrainian media dialog with "Мої файли", plus paperclip,
// drag-and-drop and paste in the editor. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const editor = "apps/web/src/features/editor/";

// ---- dialog ----
const dialogPath = editor + "editor-resource-dialog.tsx";
let dialog = readFileSync(dialogPath, "utf8").replace(/\r\n/g, "\n");
const start = dialog.indexOf("type MediaDialogProps");
const end = dialog.indexOf("export function EditorMentionDialog");
if (start < 0 || end < 0) throw new Error("dialog bounds");
dialog =
  dialog.slice(0, start) +
  `type MediaDialogProps = {
  mode: "image" | "video" | "attachment";
  onClose: () => void;
  onSelect: (selection: EditorMediaSelection) => void;
  /** New files go to the editor's upload queue; the dialog only picks them. */
  onFiles: (files: File[]) => void;
};

const DIALOG_TITLES = {
  attachment: "Вкладення",
  image: "Зображення",
  video: "Відео",
} as const;

export function EditorMediaDialog({
  mode,
  onClose,
  onSelect,
  onFiles,
}: MediaDialogProps) {
  const [tab, setTab] = useState<"upload" | "library">(
    mode === "video" ? "library" : "upload",
  );
  const [search, setSearch] = useState("");
  const { items, loading, error, run } = useServerSearch<MediaItem>(
    "Не вдалося завантажити список файлів.",
  );
  const kind =
    mode === "image" ? "IMAGE" : mode === "video" ? "VIDEO" : undefined;

  const load = useCallback((): void => {
    run(() =>
      searchEditorMedia({
        first: 24,
        ...(kind ? { kind } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    );
  }, [kind, run, search]);

  useEffect(() => {
    if (tab !== "library") return;
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search, tab]);

  return (
    <DialogShell title={DIALOG_TITLES[mode]} onClose={onClose}>
      {mode !== "video" ? (
        <div role="tablist" aria-label="Джерело файлу" className={styles.tabs}>
          {(
            [
              ["upload", "Завантажити"],
              ["library", "Мої файли"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.hint}>Завантаження відео поки не підтримується.</p>
      )}
      {tab === "upload" && mode !== "video" ? (
        <div role="tabpanel" className={styles.dropzone}>
          <Upload aria-hidden="true" size={26} />
          <p>Перетягніть файли сюди або вставте їх із буфера (Ctrl+V)</p>
          <label className={styles.upload}>
            <span>Вибрати файли</span>
            <input
              type="file"
              multiple
              accept={uploadAccept(mode)}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length) onFiles(files);
              }}
            />
          </label>
          <small>
            {mode === "image"
              ? "JPG, PNG або WebP, до 5 МБ."
              : "JPG, PNG, WebP, PDF, ZIP, TXT або MD, до 25 МБ."}
          </small>
        </div>
      ) : (
        <div role="tabpanel">
          <SearchField value={search} onChange={setSearch} label="Пошук файлу" />
          <div className={styles.actions}>
            <button type="button" className={styles.refresh} onClick={load}>
              <RefreshCw aria-hidden="true" size={15} /> Оновити
            </button>
          </div>
          <ResourceState loading={loading} error={error} />
          {!loading && !error && items?.length === 0 ? (
            <p className={styles.empty}>
              {search.trim()
                ? "Нічого не знайдено."
                : "Тут з'являться файли, які ви вже завантажували."}
            </p>
          ) : null}
          <div className={styles.grid}>
            {items?.map((item) => {
              const Icon =
                item.kind === "IMAGE"
                  ? ImageIcon
                  : item.kind === "VIDEO"
                    ? Video
                    : FileText;
              return (
                <button
                  type="button"
                  className={styles.resource}
                  key={item.id}
                  onClick={() =>
                    onSelect({
                      id: item.id,
                      kind: item.kind,
                      label: item.originalFilename,
                    })
                  }
                >
                  <Icon aria-hidden="true" size={20} />
                  <span>{item.originalFilename}</span>
                  <small>{item.mimeType}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </DialogShell>
  );
}

` +
  dialog.slice(end);
writeFileSync(dialogPath, dialog);

edit(dialogPath, [
  [
    `import {
  searchEditorMedia,
  searchMentionMembers,
  uploadEditorMedia,
} from "./editor-actions";`,
    `import { searchEditorMedia, searchMentionMembers } from "./editor-actions";
import { uploadAccept } from "./editor-upload-model";`,
  ],
  [`function ResourceState({`, `function ResourceState({`],
  [
    `  if (loading) return <p className={styles.empty}>Scanning DSS resources…</p>;`,
    `  if (loading) return <p className={styles.empty}>Шукаємо…</p>;`,
  ],
  [`aria-label="Close dialog"`, `aria-label="Закрити"`],
]);

let css = readFileSync(
  editor + "editor-resource-dialog.module.css",
  "utf8",
).replace(/\r\n/g, "\n");
// The warning moved to the upload queue.
const warningStart = css.indexOf(".warning {");
const warningEnd = css.indexOf(".grid {");
if (warningStart >= 0) {
  css =
    css.slice(0, warningStart) +
    `.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}

.tabs button {
  border-bottom: 2px solid transparent;
  padding: 7px 11px;
  color: #94a3b8;
  font-size: 14px;
}

.tabs button[aria-selected="true"] {
  border-bottom-color: #8b5cf6;
  color: #f1f5f9;
}

.dropzone {
  display: grid;
  justify-items: center;
  gap: 10px;
  border: 1px dashed rgba(139, 92, 246, 0.45);
  border-radius: 12px;
  padding: 26px 16px;
  color: #cbd5e1;
  text-align: center;
}

.dropzone small {
  color: #64748b;
}

` +
    css.slice(warningEnd);
}
css = css
  .replace(/\n\.notice \{\n  margin: 10px 0 0;\n  color: #67e8f9;\n\}\n/, "")
  .replace(".hint,\n.notice {", ".hint {");
writeFileSync(editor + "editor-resource-dialog.module.css", css);

// ---- editor ----
edit(editor + "dss-editor.tsx", [
  [
    `  /** Blocks to append; a new \`key\` appends again. */`,
    `  /** True while a file is still on its way into the document. */
  onUploadingChange?: (uploading: boolean) => void;
  /** Blocks to append; a new \`key\` appends again. */`,
  ],
  [
    `  insertion = null,
  onRequestAction,
}: DssEditorProps) {`,
    `  insertion = null,
  onRequestAction,
  onUploadingChange,
}: DssEditorProps) {`,
  ],
  [
    `  const inserted = useRef(0);`,
    `  const [dragging, setDragging] = useState(false);
  const uploads = useEditorUploads((uploaded) => {
    if (!editor || editor.isDestroyed) return;
    // Appended at the end without moving the cursor: the author keeps typing.
    editor.commands.insertContentAt(
      editor.state.doc.content.size,
      mediaNode(uploaded.mode, uploaded.mediaId, uploaded.label),
      { updateSelection: false },
    );
  }, onUploadingChange);
  const takesFiles =
    editable &&
    !onRequestAction &&
    resolved.toolbar.some((group) => group.tools.includes("attachment"));
  /** Dropped and pasted files are attached; the picture button places inline. */
  const addFiles = (files: File[]): void => {
    uploads.add(files, activeDialog === "image" ? "image" : "attachment");
    if (activeDialog === "image" || activeDialog === "attachment") {
      setActiveDialog(null);
    }
  };
  const carriesFiles = (event: React.DragEvent): boolean =>
    takesFiles && Array.from(event.dataTransfer.types).includes("Files");
  const inserted = useRef(0);`,
  ],
  [
    `    const content =
      activeDialog === "attachment"
        ? {
            type: "attachment",
            attrs: { mediaId: selection.id, label: selection.label },
          }
        : {
            type: "mediaReference",
            attrs: {
              mediaId: selection.id,
              alt: selection.label,
              caption: "",
            },
          };`,
    `    const content = mediaNode(
      activeDialog === "attachment" ? "attachment" : "image",
      selection.id,
      selection.label,
    );`,
  ],
  [
    `    <section className={styles.shell} aria-label={ariaLabel}>`,
    `    <section
      className={styles.shell}
      aria-label={ariaLabel}
      data-dragging={dragging || undefined}
      // Capture phase: files never reach the text engine's own handlers.
      onDragOverCapture={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDropCapture={(event) => {
        setDragging(false);
        if (!carriesFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        addFiles(Array.from(event.dataTransfer.files));
      }}
      onPasteCapture={(event) => {
        const files = Array.from(event.clipboardData.files);
        // Office apps copy text together with a picture of it: keep the text.
        if (
          !takesFiles ||
          !files.length ||
          event.clipboardData.getData("text/plain")
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        addFiles(files);
      }}
    >`,
  ],
  [
    `      {editable &&
      (profile === "FORUM_TOPIC"`,
    `      <EditorUploadQueue
        uploads={uploads.uploads}
        onConfirmImages={uploads.confirmImages}
        onCancelImages={uploads.cancelImages}
        onDismiss={uploads.remove}
      />
      {editable &&
      (profile === "FORUM_TOPIC"`,
  ],
  [
    `          onSelect={insertMedia}`,
    `          onSelect={insertMedia}
          onFiles={addFiles}`,
  ],
  [
    `function tableCell(`,
    `function mediaNode(
  mode: "image" | "attachment",
  mediaId: string,
  label: string,
) {
  return mode === "attachment"
    ? { type: "attachment", attrs: { mediaId, label } }
    : { type: "mediaReference", attrs: { mediaId, alt: label, caption: "" } };
}

function tableCell(`,
  ],
  [
    `  image: { label: "Insert image",`,
    `  image: { label: "Вставити зображення",`,
  ],
  [`  video: { label: "Insert video",`, `  video: { label: "Вставити відео",`],
  [
    `  attachment: { label: "Attach file",`,
    `  attachment: { label: "Прикріпити файл",`,
  ],
  [
    `} from "./editor-resource-dialog";`,
    `} from "./editor-resource-dialog";
import { EditorUploadQueue } from "./editor-upload-queue";
import { useEditorUploads } from "./use-editor-uploads";`,
  ],
]);

let editorCss = readFileSync(editor + "dss-editor.module.css", "utf8").replace(
  /\r\n/g,
  "\n",
);
editorCss = editorCss.replace(
  ".toolbar",
  `.shell[data-dragging] {
  outline: 2px dashed #8b5cf6;
  outline-offset: -4px;
}

.toolbar`,
);
writeFileSync(editor + "dss-editor.module.css", editorCss);

// ---- forum forms ----
const forum = "apps/web/src/features/forum/";

edit(forum + "forum-reply-composer.tsx", [
  [
    `  allowsGatedContent = false,
}: {`,
    `  allowsGatedContent = false,
  allowsAttachments = false,
}: {`,
  ],
  [
    `  allowsGatedContent?: boolean;
}) {`,
    `  allowsGatedContent?: boolean;
  /** The section lets posts carry files. */
  allowsAttachments?: boolean;
}) {`,
  ],
  [
    `  const [pending, start] = useTransition();`,
    `  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);`,
  ],
  [
    `        permissions={allowsGatedContent ? ["CONTENT_GATE_CONFIGURE"] : []}`,
    `        permissions={forumEditorPermissions(
          allowsAttachments,
          allowsGatedContent,
        )}
        onUploadingChange={setUploading}`,
  ],
  [
    `          disabled={pending}
        >
          <Send`,
    `          disabled={pending || uploading}
        >
          <Send`,
  ],
  [
    `          {pending ? "Надсилаємо…" : "Надіслати відповідь"}`,
    `          {uploading
            ? "Файли обробляються…"
            : pending
              ? "Надсилаємо…"
              : "Надіслати відповідь"}`,
  ],
  [
    `import { createForumReply } from "./forum-actions";`,
    `import { createForumReply } from "./forum-actions";
import { forumEditorPermissions } from "./forum-editor-permissions";`,
  ],
]);

edit(forum + "forum-post-editor.tsx", [
  [
    `  allowsGatedContent = false,
  children,`,
    `  allowsGatedContent = false,
  allowsAttachments = false,
  children,`,
  ],
  [
    `  allowsGatedContent?: boolean;
  /** The read-only`,
    `  allowsGatedContent?: boolean;
  /** The section lets posts carry files. */
  allowsAttachments?: boolean;
  /** The read-only`,
  ],
  [
    `  const [pending, start] = useTransition();`,
    `  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);`,
  ],
  [
    `        permissions={allowsGatedContent ? ["CONTENT_GATE_CONFIGURE"] : []}`,
    `        permissions={forumEditorPermissions(
          allowsAttachments,
          allowsGatedContent,
        )}
        onUploadingChange={setUploading}`,
  ],
  [
    `        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Зберігаємо…" : "Зберегти зміни"}`,
    `        <Button type="button" onClick={save} disabled={pending || uploading}>
          {uploading
            ? "Файли обробляються…"
            : pending
              ? "Зберігаємо…"
              : "Зберегти зміни"}`,
  ],
  [
    `import { addForumStaffNote, editForumPost } from "./forum-actions";`,
    `import { addForumStaffNote, editForumPost } from "./forum-actions";
import { forumEditorPermissions } from "./forum-editor-permissions";`,
  ],
]);

edit(forum + "forum-post-card.tsx", [
  [
    `  allowsGatedContent = false,
`,
    `  allowsGatedContent = false,
  allowsAttachments = false,
`,
  ],
  [
    `  allowsGatedContent?: boolean;
`,
    `  allowsGatedContent?: boolean;
  allowsAttachments?: boolean;
`,
  ],
  [
    `                  allowsGatedContent={allowsGatedContent}
`,
    `                  allowsGatedContent={allowsGatedContent}
                  allowsAttachments={allowsAttachments}
`,
  ],
]);

edit("apps/web/src/app/community/forum/topics/[topicId]/page.tsx", [
  [
    `      allowsGatedContent={forum?.allowsGatedContent ?? false}
`,
    `      allowsGatedContent={forum?.allowsGatedContent ?? false}
      allowsAttachments={forum?.allowAttachments ?? false}
`,
  ],
  [
    `              allowsGatedContent={forum?.allowsGatedContent ?? false}
`,
    `              allowsGatedContent={forum?.allowsGatedContent ?? false}
              allowsAttachments={forum?.allowAttachments ?? false}
`,
  ],
]);

edit("apps/web/src/app/community/forum/new/page.tsx", [
  [
    `          allowsGatedContent: item.allowsGatedContent,
`,
    `          allowsGatedContent: item.allowsGatedContent,
          allowAttachments: item.allowAttachments,
`,
  ],
  [
    `            allowsGatedContent: sub.allowsGatedContent,
`,
    `            allowsGatedContent: sub.allowsGatedContent,
            allowAttachments: sub.allowAttachments,
`,
  ],
]);

edit(forum + "forum-topic-composer.tsx", [
  [
    `  allowsGatedContent: boolean;
}>;`,
    `  allowsGatedContent: boolean;
  allowAttachments: boolean;
}>;`,
  ],
  [
    `  const [pending, start] = useTransition();`,
    `  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);`,
  ],
  [
    `    !section || title.trim().length < MIN_TITLE || pollInvalid || pending;`,
    `    !section ||
    title.trim().length < MIN_TITLE ||
    pollInvalid ||
    pending ||
    uploading;`,
  ],
  [
    `          key={section?.allowsGatedContent ? "gated" : "plain"}
`,
    ``,
  ],
  [
    `          permissions={
            section?.allowsGatedContent
              ? ["MEDIA_UPLOAD", "CONTENT_GATE_CONFIGURE"]
              : ["MEDIA_UPLOAD"]
          }`,
    `          permissions={forumEditorPermissions(
            section?.allowAttachments ?? false,
            section?.allowsGatedContent ?? false,
          )}
          onUploadingChange={setUploading}`,
  ],
  [
    `            {pending ? "Публікуємо…" : "Опублікувати тему"}`,
    `            {uploading
              ? "Файли обробляються…"
              : pending
                ? "Публікуємо…"
                : "Опублікувати тему"}`,
  ],
  [
    `} from "./forum-actions";`,
    `} from "./forum-actions";
import { forumEditorPermissions } from "./forum-editor-permissions";`,
  ],
]);

writeFileSync(
  forum + "forum-editor-permissions.ts",
  `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-editor-permissions.ts
 *
 * 🎯 Purpose:
 * Editor tools a forum section offers: files and hidden content.
 *
 * ⚠️ Important:
 * This only decides which controls show; the API enforces section rules.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { EditorPermission } from "@dss/editor";

export function forumEditorPermissions(
  allowsAttachments: boolean,
  allowsGatedContent: boolean,
): EditorPermission[] {
  return [
    ...(allowsAttachments ? (["MEDIA_UPLOAD"] as const) : []),
    ...(allowsGatedContent ? (["CONTENT_GATE_CONFIGURE"] as const) : []),
  ];
}
`,
);
