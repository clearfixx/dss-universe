// One-off: compact variant of the editor and the docked reply form.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/web/src/", import.meta.url);
function edit(path, from, to) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
  const next = text.replace(from, () => to);
  writeFileSync(
    url,
    raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next,
  );
}

const editor = "features/editor/dss-editor.tsx";
edit(
  editor,
  `  ariaLabel?: string;
  onDocumentChange`,
  `  ariaLabel?: string;
  /**
   * One-line form that grows while writing: tools sit beside the text and the
   * technical footer is left out. Shows \`placeholder\` while empty.
   */
  compact?: boolean;
  placeholder?: string;
  onDocumentChange`,
);
edit(
  editor,
  `  ariaLabel = "DSS Editor",
`,
  `  ariaLabel = "DSS Editor",
  compact = false,
  placeholder,
`,
);
edit(
  editor,
  `      className={styles.shell}
      aria-label={ariaLabel}`,
  `      className={
        compact ? \`\${styles.shell} \${styles.compact}\` : styles.shell
      }
      aria-label={ariaLabel}
      data-empty={(compact && (editor?.isEmpty ?? true)) || undefined}
      style={
        placeholder
          ? ({
              "--dss-placeholder": JSON.stringify(placeholder),
            } as React.CSSProperties)
          : undefined
      }`,
);
edit(
  editor,
  `      <div className={styles.meta}>`,
  `      <div className={styles.meta} hidden={compact}>`,
);
edit(
  editor,
  `      aria-label={label}
      aria-pressed={active}`,
  `      aria-label={label}
      title={label}
      aria-pressed={active}`,
);

appendFileSync(
  new URL("features/editor/dss-editor.module.css", root),
  `
/* Compact: one row while empty; the tools drop below once the author writes. */
.compact {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  border-radius: 12px;
  box-shadow: none;
}

.compact > * {
  order: 3;
  flex: 1 1 100%;
}

.compact > input[type="hidden"],
.compact > .meta {
  display: none;
}

.compact > .surface {
  order: 1;
  flex: 1 1 11rem;
  min-width: 0;
  min-height: 0;
  max-height: 40vh;
  overflow-y: auto;
  padding: 4px 14px;
}

.compact .surface :global(.tiptap) {
  min-height: 0;
}

.compact .surface :global(.tiptap p) {
  margin: 0.4rem 0;
}

.compact > .toolbar {
  order: 2;
  flex: 0 1 auto;
  gap: 2px;
  padding: 4px 8px;
  border-bottom: 0;
  background: transparent;
}

.compact .toolbar button {
  min-width: 30px;
  height: 30px;
}

.compact .divider {
  display: none;
}

.compact:focus-within > .surface,
.compact:not([data-empty]) > .surface {
  flex-basis: 100%;
}

.compact:focus-within > .toolbar,
.compact:not([data-empty]) > .toolbar {
  flex-basis: 100%;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
}

.compact[data-empty] .surface :global(.tiptap > p:only-child)::before {
  float: left;
  height: 0;
  color: #64748b;
  pointer-events: none;
  content: var(--dss-placeholder, "");
}
`,
);

const composer = "features/forum/forum-reply-composer.tsx";
edit(
  composer,
  ` * Reply form under a topic: DSS Editor (forum reply profile), reply-to and
 * quotes from post buttons, cooldown and read-only feedback.`,
  ` * Compact reply form docked under a topic (owner mockup 2026-12-01): DSS
 * Editor (forum reply profile) with files and hidden content where the
 * section allows them, preview, reply-to and quotes from post buttons.`,
);
edit(
  composer,
  `import { Send, X } from "lucide-react";`,
  `import { Eye, PencilLine, Send, X } from "lucide-react";`,
);
edit(
  composer,
  `import { createForumReply } from "./forum-actions";`,
  `import { createForumReply } from "./forum-actions";
import { ForumAvatar } from "./forum-avatar";
import { ForumDocument } from "./forum-document";`,
);
edit(
  composer,
  `  allowsAttachments = false,
}: {
  topicId: string;`,
  `  allowsAttachments = false,
  author = null,
}: {
  /** The signed-in member, for the avatar beside the field. */
  author?: React.ComponentProps<typeof ForumAvatar>["member"] | null;
  topicId: string;`,
);
edit(
  composer,
  `  const [sent, setSent] = useState(false);`,
  `  const [sent, setSent] = useState(false);
  const [preview, setPreview] = useState(false);`,
);
edit(
  composer,
  `      setSent(held);
`,
  `      setSent(held);
      setPreview(false);
`,
);
edit(
  composer,
  `      const { number, quote, block } = (event as CustomEvent<ForumReplyTarget>)
        .detail;`,
  `      const { number, quote, block } = (event as CustomEvent<ForumReplyTarget>)
        .detail;
      setPreview(false);`,
);
{
  const url = new URL(composer, root);
  const raw = readFileSync(url, "utf8");
  const text = raw.replaceAll("\r\n", "\n");
  const start = text.indexOf(`  return (
    <section
      id="forum-reply"`);
  if (start < 0) throw new Error("composer layout changed");
  const next =
    text.slice(0, start) +
    `  const button =
    "inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold disabled:opacity-50";

  return (
    <section
      id="forum-reply"
      aria-labelledby="forum-reply-title"
      className="z-10 rounded-xl border border-white/10 bg-slate-950/95 p-2.5 backdrop-blur sm:sticky sm:bottom-3"
    >
      <h2 id="forum-reply-title" className="sr-only">
        Ваша відповідь
      </h2>
      {target !== null ? (
        <span className="mb-2 inline-flex items-center gap-2 rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs text-violet-200">
          Відповідь на #{target}
          <button
            type="button"
            onClick={() => setTarget(null)}
            aria-label="Прибрати ціль відповіді"
            className="rounded hover:text-white"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        {author ? (
          <ForumAvatar
            member={author}
            className="mb-0.5 hidden size-10 shrink-0 text-xs md:flex"
          />
        ) : null}
        <div className="min-w-0 flex-1 basis-64">
          {/* Kept mounted so previewing never loses the draft or uploads. */}
          <div hidden={preview}>
            <DssEditor
              key={version}
              compact
              placeholder="Напишіть відповідь…"
              profile="FORUM_REPLY"
              permissions={forumEditorPermissions(
                allowsAttachments,
                allowsGatedContent,
              )}
              onUploadingChange={setUploading}
              initialDocument={document}
              onDocumentChange={setDocument}
              insertion={insertion}
              ariaLabel="Текст відповіді"
            />
          </div>
          {preview ? (
            <div
              role="region"
              aria-label="Попередній перегляд відповіді"
              className="max-h-[40vh] overflow-y-auto rounded-xl border border-dashed border-violet-500/40 px-4 py-2"
            >
              <ForumDocument documentJson={JSON.stringify(document)} />
            </div>
          ) : null}
        </div>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((value) => !value)}
            className={\`\${button} border border-white/10 text-slate-200 hover:border-violet-400/60\`}
          >
            {preview ? (
              <PencilLine className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
            <span className="sr-only xl:not-sr-only">
              {preview ? "Редагувати" : "Попередній перегляд"}
            </span>
          </button>
          <Button
            type="button"
            className="h-10"
            onClick={submit}
            disabled={pending || uploading}
          >
            <Send className="size-4" aria-hidden="true" />
            {uploading
              ? "Файли обробляються…"
              : pending
                ? "Надсилаємо…"
                : "Надіслати відповідь"}
          </Button>
        </div>
      </div>
      {sent ? (
        <p role="status" className="mt-2 text-sm text-amber-300">
          Відповідь надіслано на перевірку. Вона з’явиться після схвалення.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </section>
  );
}
`;
  writeFileSync(
    url,
    raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next,
  );
}

edit(
  "app/community/forum/topics/[topicId]/page.tsx",
  `            <ForumReplyComposer
              topicId={topic.id}`,
  `            <ForumReplyComposer
              author={viewer}
              topicId={topic.id}`,
);
console.log("composer edits applied");
