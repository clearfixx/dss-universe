"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-post-editor.tsx
 *
 * 🎯 Purpose:
 * Inline editing of a post (opened from the footer "Ред." button): DSS Editor seeded with the current document,
 * the topic title for the first post, optimistic revision check.
 *
 * ⚠️ Important:
 * Saving is several mutations (post, type, poll, staff tag). Each finished
 * step is remembered, so saving again repeats only what failed.
 * Owner rules: a reply is editable for 10 minutes, the first post until the
 * topic gets a curator, moderators always. The API enforces it; a conflict
 * means someone else saved first.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { EditorDocument } from "@dss/editor";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { DssEditor } from "@/features/editor/dss-editor";

import {
  addForumStaffNote,
  attachForumTopicPoll,
  editForumPost,
  setForumTopicKind,
} from "./forum-actions";
import {
  EMPTY_POLL,
  ForumPollFields,
  forumPollInput,
  type ForumPollDraft,
} from "./forum-poll-fields";
import { forumEditorPermissions } from "./forum-editor-permissions";
import { useForumPostEdit } from "./forum-post-edit-scope";
import { STAFF_TAGS, type ForumStaffTagRole } from "./forum-staff-tags-model";

const STAFF_NOTE_MAX = 2000;

export function ForumPostEditor({
  post,
  topicTitle,
  path,
  staffRoles = [],
  allowsGatedContent = false,
  allowsAttachments = false,
  topic = null,
  children,
}: {
  post: Readonly<{
    id: string;
    number: number;
    revision: number;
    documentJson: string;
  }>;
  topicTitle: string;
  path: string;
  /** Staff tags the viewer may add under the post (owner 2026-11-27). */
  staffRoles?: readonly ForumStaffTagRole[];
  /** The section lets posts hide content (Command Deck switch). */
  allowsGatedContent?: boolean;
  /** The section lets posts carry files. */
  allowsAttachments?: boolean;
  /** Type settings offered with the first post. */
  topic?: Readonly<{
    id: string;
    kind: "QUESTION" | "DISCUSSION";
    canAddPoll: boolean;
  }> | null;
  /** The read-only rendering shown while not editing. */
  children: ReactNode;
}) {
  const router = useRouter();
  const { editing, setEditing } = useForumPostEdit();
  const [document, setDocument] = useState<EditorDocument>(
    () => JSON.parse(post.documentJson) as EditorDocument,
  );
  const [title, setTitle] = useState(topicTitle);
  const [kind, setKind] = useState(topic?.kind ?? "DISCUSSION");
  const [pollDraft, setPollDraft] = useState<ForumPollDraft>(EMPTY_POLL);
  const poll = forumPollInput(pollDraft);
  const typed = post.number === 1 ? topic : null;
  // What this editing session has already stored on the server.
  const saved = useRef<{
    revision: number;
    documentJson: string;
    title: string;
  } | null>(null);
  const savedKind = useRef<"QUESTION" | "DISCUSSION" | null>(null);
  const [pollAdded, setPollAdded] = useState(false);
  const offersPoll = !!typed?.canAddPoll && !pollAdded;
  const [tagRole, setTagRole] = useState<ForumStaffTagRole | null>(null);
  const [tagText, setTagText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);

  function save() {
    setError(null);
    start(async () => {
      const documentJson = JSON.stringify(document);
      const done = saved.current;
      const storedTitle = done?.title ?? topicTitle;
      if (!done || done.documentJson !== documentJson || done.title !== title) {
        const result = await editForumPost(
          {
            postId: post.id,
            expectedRevision: done?.revision ?? post.revision,
            documentJson,
            title: post.number === 1 && title !== storedTitle ? title : null,
          },
          path,
        );
        if (!result.ok) {
          setError(
            result.error.code === "CONFLICT"
              ? "Допис змінили в іншому вікні. Оновіть сторінку."
              : result.error.message,
          );
          return;
        }
        saved.current = {
          revision: result.data.revision,
          documentJson,
          title,
        };
      }
      const failed = (what: string, message: string) =>
        setError(
          `Допис збережено, але ${what}: ${message} Натисніть «Зберегти зміни», щоб повторити.`,
        );
      if (typed && kind !== (savedKind.current ?? typed.kind)) {
        const changed = await setForumTopicKind(typed.id, kind, path);
        if (!changed.ok) return failed("тип не змінено", changed.error.message);
        savedKind.current = kind;
      }
      if (typed && offersPoll && poll.input) {
        const added = await attachForumTopicPoll(typed.id, poll.input, path);
        if (!added.ok) {
          return failed("опитування не додано", added.error.message);
        }
        setPollAdded(true);
        setPollDraft(EMPTY_POLL);
      }
      const note = tagText.trim();
      if (tagRole && note) {
        const added = await addForumStaffNote(post.id, note, path, tagRole);
        if (!added.ok) return failed("тег не додано", added.error.message);
      }
      saved.current = null;
      savedKind.current = null;
      setTagRole(null);
      setTagText("");
      setEditing(false);
      router.refresh();
    });
  }

  function cancel() {
    // A half-finished save leaves the page behind the server; start afresh.
    if (saved.current) router.refresh();
    saved.current = null;
    savedKind.current = null;
    setError(null);
    setEditing(false);
  }

  if (!editing) return <>{children}</>;

  return (
    <div className="space-y-3 rounded-card border border-violet-500/30 bg-card p-3">
      {post.number === 1 ? (
        <label className="block space-y-1 text-sm">
          <span className="text-foreground">Заголовок теми</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-md border border-input bg-field px-3 py-2 text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </label>
      ) : null}
      {typed ? (
        <fieldset className="flex flex-wrap items-center gap-4 text-sm">
          <legend className="mb-1 text-foreground">Тип теми</legend>
          {(
            [
              ["QUESTION", "Питання"],
              ["DISCUSSION", "Обговорення"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name={`topic-kind-${typed.id}`}
                checked={kind === value}
                onChange={() => setKind(value)}
                className="accent-primary"
              />
              {label}
            </label>
          ))}
        </fieldset>
      ) : null}
      {offersPoll ? (
        <ForumPollFields value={pollDraft} onChange={setPollDraft} />
      ) : null}
      <DssEditor
        profile={post.number === 1 ? "FORUM_TOPIC" : "FORUM_REPLY"}
        permissions={forumEditorPermissions(
          allowsAttachments,
          allowsGatedContent,
        )}
        onUploadingChange={setUploading}
        initialDocument={document}
        onDocumentChange={setDocument}
        ariaLabel={`Редагування допису #${post.number}`}
      />
      {staffRoles.length ? (
        <div className="space-y-2">
          <div
            role="group"
            aria-label="Теги персоналу"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="text-xs text-muted-foreground">Теги:</span>
            {staffRoles.map((role) => {
              const tag = STAFF_TAGS[role];
              const active = tagRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTagRole(active ? null : role)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ring-1 ${tag.ring} ${
                    active
                      ? "bg-secondary text-white"
                      : "text-foreground hover:bg-secondary"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-4 items-center justify-center rounded-sm font-serif text-[11px] font-bold text-white ${tag.square}`}
                  >
                    {tag.letter}
                  </span>
                  {tag.tag}
                </button>
              );
            })}
          </div>
          {tagRole ? (
            <label className="block space-y-1 text-sm">
              <span className="text-foreground">
                {STAFF_TAGS[tagRole].tag}: текст у рамці під дописом
              </span>
              <textarea
                value={tagText}
                maxLength={STAFF_NOTE_MAX}
                onChange={(event) => setTagText(event.target.value)}
                rows={3}
                className="w-full rounded-md border border-input bg-field px-3 py-2 text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              />
            </label>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {error ? (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="ml-auto"
          onClick={cancel}
          disabled={pending}
        >
          Скасувати
        </Button>
        <Button
          type="button"
          onClick={save}
          disabled={pending || uploading || (offersPoll && poll.invalid)}
        >
          {uploading
            ? "Файли обробляються…"
            : pending
              ? "Зберігаємо…"
              : "Зберегти зміни"}
        </Button>
      </div>
    </div>
  );
}
