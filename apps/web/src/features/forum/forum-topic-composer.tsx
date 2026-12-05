"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-topic-composer.tsx
 *
 * 🎯 Purpose:
 * New topic form from the owner mockups: section, type (question or
 * discussion), title, DSS Editor, curated tags and an optional poll.
 *
 * ⚠️ Important:
 * Hidden blocks are offered only in sections that allow them; tags come
 * only from the section's curated list (max 5). The API enforces cooldown,
 * read-only mode and every validation; the form explains the result.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createEmptyEditorDocument, type EditorDocument } from "@dss/editor";
import { HelpCircle, MessagesSquare, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DssEditor } from "@/features/editor/dss-editor";

import {
  attachForumTopicPoll,
  createForumTopic,
  getForumSectionTags,
  setForumTopicTags,
} from "./forum-actions";
import { submitTopicForReview } from "./forum-premoderation-actions";
import { forumEditorPermissions } from "./forum-editor-permissions";
import {
  EMPTY_POLL,
  ForumPollFields,
  forumPollInput,
  type ForumPollDraft,
} from "./forum-poll-fields";

export type ForumComposerSection = Readonly<{
  id: string;
  title: string;
  category: string;
  allowsGatedContent: boolean;
  allowAttachments: boolean;
}>;

type Tag = { id: string; slug: string; label: string };
const MAX_TAGS = 5;
const MIN_TITLE = 5;
const MAX_TITLE = 160;

export function ForumTopicComposer({
  sections,
  initialForumId,
}: {
  sections: readonly ForumComposerSection[];
  initialForumId: string | null;
}) {
  const router = useRouter();
  const [forumId, setForumId] = useState(
    initialForumId && sections.some((s) => s.id === initialForumId)
      ? initialForumId
      : "",
  );
  const [kind, setKind] = useState<"QUESTION" | "DISCUSSION">("QUESTION");
  const [title, setTitle] = useState("");
  const [document, setDocument] = useState<EditorDocument>(() =>
    createEmptyEditorDocument("FORUM_TOPIC"),
  );
  const [available, setAvailable] = useState<Tag[]>([]);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [pollDraft, setPollDraft] = useState<ForumPollDraft>(EMPTY_POLL);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);

  const section = sections.find((s) => s.id === forumId) ?? null;

  function chooseSection(next: string) {
    setForumId(next);
    setTagIds([]);
    setAvailable([]);
    if (!next) return;
    void getForumSectionTags(next).then((result) =>
      setAvailable(result.ok ? result.data : []),
    );
  }

  // Load tags for a section preselected from the URL.
  useEffect(() => {
    if (!initialForumId) return;
    let live = true;
    void getForumSectionTags(initialForumId).then((result) => {
      if (live && result.ok) setAvailable(result.data);
    });
    return () => {
      live = false;
    };
  }, [initialForumId]);

  const { input: poll, invalid: pollInvalid } = forumPollInput(pollDraft);
  const invalid =
    !section ||
    title.trim().length < MIN_TITLE ||
    pollInvalid ||
    pending ||
    uploading;

  function submit() {
    setError(null);
    start(async () => {
      const input = {
        forumId,
        kind,
        title: title.trim(),
        documentJson: JSON.stringify(document),
      };
      const created = await createForumTopic(input);
      if (!created.ok) {
        // A forum with premoderation refuses to publish; try the queue,
        // which keeps the tags and the poll until approval.
        if (created.error.code === "CONFLICT") {
          const queued = await submitTopicForReview(input, { tagIds, poll });
          if (queued.ok) {
            router.push(`/community/forum/${forumId}?sent=1`);
            return;
          }
          // CONFLICT again means the post is not held at all.
          setError(
            queued.error.code === "CONFLICT"
              ? created.error.message
              : queued.error.message,
          );
          return;
        }
        setError(created.error.message);
        return;
      }
      const topicId = created.data.topic.id;
      const followUps: string[] = [];
      if (tagIds.length) {
        const tagged = await setForumTopicTags(topicId, tagIds);
        if (!tagged.ok) followUps.push(`теги: ${tagged.error.message}`);
      }
      if (poll) {
        const attached = await attachForumTopicPoll(topicId, poll);
        if (!attached.ok) {
          followUps.push(`опитування: ${attached.error.message}`);
        }
      }
      if (followUps.length) {
        // The topic exists; tell the author what still needs attention.
        setError(
          `Тему створено, але не вдалося додати ${followUps.join("; ")}.`,
        );
      }
      router.push(`/community/forum/topics/${topicId}`);
    });
  }

  const field =
    "w-full rounded-md border border-input bg-field px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
  const required = (
    <span className="text-rose-400" aria-hidden="true">
      {" "}
      *
    </span>
  );

  return (
    <form
      className="space-y-4 rounded-card border border-border bg-card p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!invalid) submit();
      }}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <label className="block space-y-1.5 text-sm">
          <span className="font-semibold text-white">
            Розділ (форум){required}
          </span>
          <select
            className={field}
            value={forumId}
            onChange={(event) => chooseSection(event.target.value)}
            required
            aria-label="Розділ (форум)"
          >
            <option value="">Оберіть розділ…</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.category} › {s.title}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-semibold text-white">
            Тип теми{required}
          </legend>
          <div className="grid grid-cols-2 rounded-md border border-border bg-background p-0.5">
            {(
              [
                ["QUESTION", "Питання", HelpCircle],
                ["DISCUSSION", "Обговорення", MessagesSquare],
              ] as const
            ).map(([value, label, Icon]) => (
              <label
                key={value}
                className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium transition motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
                  kind === value
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:text-white"
                }`}
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="sr-only"
                />
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <label className="block space-y-1.5 text-sm">
        <span className="font-semibold text-white">
          Заголовок теми{required}
        </span>
        <input
          className={field}
          value={title}
          maxLength={MAX_TITLE}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Коротко й зрозуміло: про що тема"
          required
        />
        <span className="block text-right text-xs text-muted-foreground">
          {title.length} / {MAX_TITLE}
        </span>
      </label>

      <div className="space-y-1.5 text-sm">
        <span className="font-semibold text-white">
          Опис / зміст теми{required}
        </span>
        <DssEditor
          profile="FORUM_TOPIC"
          permissions={forumEditorPermissions(
            section?.allowAttachments ?? false,
            section?.allowsGatedContent ?? false,
          )}
          onUploadingChange={setUploading}
          initialDocument={document}
          onDocumentChange={setDocument}
          ariaLabel="Перший допис теми"
        />
        {section ? (
          <p className="text-xs text-muted-foreground">
            {section.allowsGatedContent
              ? "Прихований блок можна додати з панелі редактора."
              : "Приховані блоки в цьому розділі вимкнені."}
          </p>
        ) : null}
      </div>

      {available.length ? (
        <fieldset className="space-y-1.5 text-sm">
          <legend className="mb-1.5 font-semibold text-white">Теги</legend>
          <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-background p-1.5">
            {available.map((tag) => {
              const on = tagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && tagIds.length >= MAX_TAGS}
                  onClick={() =>
                    setTagIds(
                      on
                        ? tagIds.filter((id) => id !== tag.id)
                        : [...tagIds, tag.id],
                    )
                  }
                  className={`rounded-md px-2.5 py-1 text-xs transition motion-reduce:transition-none disabled:opacity-40 ${
                    on
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground hover:bg-secondary"
                  }`}
                >
                  #{tag.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Оберіть теги з доступного переліку для цього розділу (до {MAX_TAGS}
            ).
          </p>
        </fieldset>
      ) : null}

      <ForumPollFields value={pollDraft} onChange={setPollDraft} />

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        {error ? (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Кулдаун між дописами: 60 с.
          </p>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <Link
            href={section ? `/community/forum/${section.id}` : "/community"}
            className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium text-foreground hover:bg-secondary"
          >
            Скасувати
          </Link>
          <Button type="submit" className="h-10 px-4" disabled={invalid}>
            <Send className="size-4" aria-hidden="true" />
            {uploading
              ? "Файли обробляються…"
              : pending
                ? "Публікуємо…"
                : "Опублікувати тему"}
          </Button>
        </div>
      </div>
    </form>
  );
}
