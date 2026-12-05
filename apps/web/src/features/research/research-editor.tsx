"use client";

import { createEmptyEditorDocument, type EditorDocument } from "@dss/editor";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DssEditor } from "@/features/editor/dss-editor";
import type { ResearchOwnDraftQuery } from "@/gql/graphql";

import {
  createResearchDraft,
  saveResearchDraft,
  submitResearchDraft,
} from "./research-actions";

type Draft = NonNullable<ResearchOwnDraftQuery["researchOwnDraft"]>;

function parseDocument(value?: string): EditorDocument {
  if (!value) return createEmptyEditorDocument("WIKI");
  try {
    return JSON.parse(value) as EditorDocument;
  } catch {
    return createEmptyEditorDocument("WIKI");
  }
}

export function ResearchEditor({
  draft,
  canSelfPublish,
}: {
  draft?: Draft | null;
  canSelfPublish: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(draft?.title ?? "");
  const [summary, setSummary] = useState(draft?.summary ?? "");
  const [slug, setSlug] = useState(draft?.proposedSlug ?? "");
  const [document, setDocument] = useState(() =>
    parseDocument(draft?.documentJson),
  );
  const [version, setVersion] = useState(draft?.version ?? 0);
  const [editSummary, setEditSummary] = useState("");
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pageId = draft?.pageId;

  const save = () =>
    startTransition(async () => {
      try {
        const common = {
          title: title.trim(),
          summary: summary.trim(),
          proposedSlug: slug.trim(),
          documentJson: JSON.stringify(document),
        };
        if (!common.title || !common.proposedSlug)
          throw new Error("Вкажіть заголовок і адресу статті.");
        if (uploading)
          throw new Error("Дочекайтеся завершення завантаження файлів.");
        if (pageId) {
          const receipt = await saveResearchDraft({
            ...common,
            pageId,
            expectedVersion: version,
          });
          if (!receipt) throw new Error("Чернетку не збережено.");
          setVersion(receipt.version);
          setDirty(false);
          setMessage(`Збережено версію ${receipt.version}.`);
          router.refresh();
        } else {
          const receipt = await createResearchDraft(common);
          if (!receipt) throw new Error("Чернетку не створено.");
          router.replace(`/research/drafts/${receipt.pageId}`);
        }
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Не вдалося зберегти чернетку.",
        );
      }
    });

  const submit = (selfPublish: boolean) =>
    startTransition(async () => {
      try {
        if (!pageId) throw new Error("Спочатку створіть чернетку.");
        if (dirty) throw new Error("Спочатку збережіть останні зміни.");
        if (uploading)
          throw new Error("Дочекайтеся завершення завантаження файлів.");
        if (!editSummary.trim()) throw new Error("Опишіть зроблені зміни.");
        const receipt = await submitResearchDraft(
          { pageId, expectedVersion: version, editSummary: editSummary.trim() },
          selfPublish,
        );
        if (!receipt) throw new Error("Ревізію не подано.");
        setMessage(
          selfPublish
            ? "Правку опубліковано."
            : "Правку надіслано на перевірку.",
        );
        router.push("/research/drafts");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Дія недоступна.");
      }
    });

  const changed = () => setDirty(true);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">
          Research Lab · редактор
        </p>
        <h1 className="mt-2 text-3xl font-semibold">
          {draft ? "Редагування чернетки" : "Нова стаття"}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Правки зберігаються за версією. Після подання текст розглядає
          Guardian.
        </p>
      </header>
      <section
        aria-label="Стаття"
        className="space-y-5 rounded-2xl border border-white/10 bg-slate-950/60 p-5 sm:p-7"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm">
            Заголовок
            <Input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                changed();
              }}
              required
            />
          </label>
          <label className="space-y-2 text-sm">
            Адреса (slug)
            <Input
              value={slug}
              onChange={(event) => {
                setSlug(event.target.value);
                changed();
              }}
              required
            />
          </label>
        </div>
        <label className="block space-y-2 text-sm">
          Короткий опис
          <Textarea
            value={summary}
            onChange={(event) => {
              setSummary(event.target.value);
              changed();
            }}
            rows={3}
          />
        </label>
        <DssEditor
          profile="WIKI"
          permissions={["MEDIA_UPLOAD"]}
          initialDocument={document}
          onDocumentChange={(next) => {
            setDocument(next);
            changed();
          }}
          onUploadingChange={setUploading}
          ariaLabel="Редактор Research Lab"
        />
      </section>
      <div className="space-y-4 rounded-2xl border border-white/10 p-5">
        {draft ? (
          <label className="block space-y-2 text-sm">
            Підсумок змін
            <Textarea
              value={editSummary}
              onChange={(event) => setEditSummary(event.target.value)}
              rows={2}
            />
          </label>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button onClick={save} disabled={pending || uploading}>
            {pending ? "Зачекайте…" : "Зберегти чернетку"}
          </Button>
          {draft ? (
            <Button
              onClick={() => submit(false)}
              disabled={pending || uploading || dirty}
              variant="outline"
            >
              Надіслати на перевірку
            </Button>
          ) : null}
          {draft && canSelfPublish ? (
            <Button
              onClick={() => submit(true)}
              disabled={pending || uploading || dirty}
              variant="outline"
            >
              Опублікувати власну правку
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-slate-400" role="status">
          {message ??
            (dirty
              ? "Є незбережені зміни."
              : draft
                ? `Версія ${version} збережена.`
                : "Створіть чернетку, щоб продовжити.")}
        </p>
      </div>
    </div>
  );
}
