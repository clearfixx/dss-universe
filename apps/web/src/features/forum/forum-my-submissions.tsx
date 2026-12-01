/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-my-submissions.tsx
 *
 * 🎯 Purpose:
 * The author's own posts that wait for approval or were rejected (owner
 * 2026-11-30): shown only to the author, with the reason of a rejection.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import type { EditorDocument } from "@dss/editor";
import { Clock, CircleX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DssEditor } from "@/features/editor/dss-editor";
import type { ForumSubmissionFieldsFragment } from "@/gql/graphql";

import { ForumDocument } from "./forum-document";
import { forumWhen } from "./forum-format";
import {
  reviseSubmission,
  withdrawSubmission,
} from "./forum-premoderation-actions";
import { ForumSubmissionExtras } from "./forum-submission-extras";

function Submission({ item }: { item: ForumSubmissionFieldsFragment }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [document, setDocument] = useState<EditorDocument>(
    () => JSON.parse(item.documentJson) as EditorDocument,
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const rejected = item.status === "REJECTED";

  function run(
    action: () => ReturnType<typeof withdrawSubmission>,
    after?: () => void,
  ) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  return (
    <li className="space-y-2 rounded-xl border border-dashed border-amber-400/40 bg-amber-400/[0.04] p-4">
      <p
        className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${
          rejected ? "text-rose-300" : "text-amber-300"
        }`}
      >
        {rejected ? (
          <CircleX className="size-4" aria-hidden="true" />
        ) : (
          <Clock className="size-4" aria-hidden="true" />
        )}
        {rejected ? "Відхилено" : "Очікує на перевірку"}
        <span className="text-xs font-normal text-slate-500">
          {item.topicId ? "Відповідь" : `Нова тема «${item.title}»`} ·{" "}
          {forumWhen(item.createdAt as string)} · бачите лише ви
        </span>
      </p>
      {rejected && item.rejectionReason ? (
        <p className="text-sm text-rose-200">Причина: {item.rejectionReason}</p>
      ) : null}
      {editing ? (
        <DssEditor
          profile={item.topicId ? "FORUM_REPLY" : "FORUM_TOPIC"}
          initialDocument={document}
          onDocumentChange={setDocument}
          onUploadingChange={setUploading}
          ariaLabel="Редагування допису на перевірці"
        />
      ) : (
        <ForumDocument documentJson={JSON.stringify(document)} />
      )}
      <ForumSubmissionExtras tags={item.tags} poll={item.poll} />
      {error ? (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {editing ? (
          <Button
            type="button"
            size="sm"
            disabled={pending || uploading}
            onClick={() =>
              run(
                () => reviseSubmission(item.id, JSON.stringify(document)),
                () => setEditing(false),
              )
            }
          >
            Зберегти зміни
          </Button>
        ) : !rejected ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEditing(true)}
          >
            Редагувати
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => withdrawSubmission(item.id))}
        >
          {rejected ? "Прибрати" : "Відкликати"}
        </Button>
      </div>
    </li>
  );
}

export function ForumMySubmissions({
  items,
}: {
  items: readonly ForumSubmissionFieldsFragment[];
}) {
  if (!items.length) return null;
  return (
    <section aria-label="Ваші дописи на перевірці">
      <ul className="space-y-3">
        {items.map((item) => (
          <Submission key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}
