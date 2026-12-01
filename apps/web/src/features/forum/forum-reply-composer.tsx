"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-reply-composer.tsx
 *
 * 🎯 Purpose:
 * Compact reply form docked under a topic (owner mockup 2026-12-01): DSS
 * Editor (forum reply profile) with files and hidden content where the
 * section allows them, preview, reply-to and quotes from post buttons.
 *
 * ⚠️ Important:
 * The API enforces every rule (cooldown, read-only, closed topic, hidden
 * blocks only in enabled forums); the form only explains the result.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  createEmptyEditorDocument,
  type EditorDocument,
  type EditorNode,
} from "@dss/editor";
import { Eye, PencilLine, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DssEditor } from "@/features/editor/dss-editor";

import { createForumReply } from "./forum-actions";
import { ForumAvatar } from "./forum-avatar";
import { ForumDocument } from "./forum-document";
import { forumEditorPermissions } from "./forum-editor-permissions";
import { submitReplyForReview } from "./forum-premoderation-actions";
import { forumQuotedNumbers } from "./forum-quote-model";
import {
  FORUM_REPLY_EVENT,
  type ForumReplyTarget,
} from "./forum-topic-controls";

/** Only empty lines: nothing a preview could show. */
function isBlank(document: EditorDocument): boolean {
  return (document.content.content ?? []).every(
    (node) => node.type === "paragraph" && !node.content?.length,
  );
}

export function ForumReplyComposer({
  topicId,
  path,
  lastPage,
  allowsGatedContent = false,
  allowsAttachments = false,
  author = null,
}: {
  /** The signed-in member, for the avatar beside the field. */
  author?: React.ComponentProps<typeof ForumAvatar>["member"] | null;
  topicId: string;
  path: string;
  /** Path of the last page, where the new reply appears. */
  lastPage: string;
  /** The section lets posts hide content (Command Deck switch). */
  allowsGatedContent?: boolean;
  /** The section lets posts carry files. */
  allowsAttachments?: boolean;
}) {
  const router = useRouter();
  const [document, setDocument] = useState<EditorDocument>(() =>
    createEmptyEditorDocument("FORUM_REPLY"),
  );
  const [version, setVersion] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [insertion, setInsertion] = useState<{
    key: number;
    blocks: EditorNode[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let key = 0;
    const listener = (event: Event) => {
      const { number, quote, block } = (event as CustomEvent<ForumReplyTarget>)
        .detail;
      setPreview(false);
      if (!quote) setTarget(number);
      if (block) setInsertion({ key: ++key, blocks: [block] });
    };
    window.addEventListener(FORUM_REPLY_EVENT, listener);
    return () => window.removeEventListener(FORUM_REPLY_EVENT, listener);
  }, []);

  function submit() {
    setError(null);
    start(async () => {
      const input = {
        topicId,
        documentJson: JSON.stringify(document),
        replyToNumber: target,
        quotedNumbers: forumQuotedNumbers(document),
      };
      const result = await createForumReply(input, path);
      let held = false;
      if (!result.ok) {
        // A forum with premoderation refuses to publish; try the queue.
        if (result.error.code === "CONFLICT") {
          const queued = await submitReplyForReview(input);
          held = queued.ok;
          // CONFLICT again means the post is not held at all.
          if (!queued.ok && queued.error.code !== "CONFLICT") {
            setError(queued.error.message);
            return;
          }
        }
        if (!held) {
          setError(result.error.message);
          return;
        }
      }
      setSent(held);
      setPreview(false);
      setDocument(createEmptyEditorDocument("FORUM_REPLY"));
      setVersion((value) => value + 1);
      setTarget(null);
      setInsertion(null);
      if (result.ok) router.push(`${lastPage}#post-${result.data.number}`);
      else router.refresh();
    });
  }

  const button =
    "inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold disabled:opacity-50";

  return (
    <section
      id="forum-reply"
      aria-labelledby="forum-reply-title"
      // No backdrop filter: it would trap the editor's fixed dialogs inside.
      className="z-10 rounded-xl border border-white/10 bg-slate-950 p-2.5 has-[[role=dialog]]:z-[100] sm:sticky sm:bottom-3"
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
        <div className="min-w-0 flex-1 basis-80">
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
              {isBlank(document) ? (
                <p className="py-1 text-sm text-slate-500">
                  Напишіть щось, щоб побачити, як це виглядатиме.
                </p>
              ) : (
                <ForumDocument documentJson={JSON.stringify(document)} />
              )}
            </div>
          ) : null}
        </div>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            aria-pressed={preview}
            title={preview ? "Редагувати" : "Попередній перегляд"}
            onClick={() => setPreview((value) => !value)}
            className={`${button} border border-white/10 text-slate-200 hover:border-violet-400/60`}
          >
            {preview ? (
              <PencilLine className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
            <span className="sr-only">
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
                : "Надіслати"}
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
