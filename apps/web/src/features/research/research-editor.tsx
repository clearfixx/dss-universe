"use client";

import {
  createEmptyEditorDocument,
  validateEditorDocument,
  type EditorDocument,
} from "@dss/editor";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DssEditor } from "@/features/editor/dss-editor";
import { EditorUploadQueue } from "@/features/editor/editor-upload-queue";
import { useEditorUploads } from "@/features/editor/use-editor-uploads";
import type { ResearchOwnDraftQuery } from "@/gql/graphql";

import {
  createResearchDraft,
  saveResearchDraft,
  submitResearchDraft,
} from "./research-actions";

type Draft = NonNullable<ResearchOwnDraftQuery["researchOwnDraft"]>;

function parseDocument(
  value: string | undefined,
  existing: boolean,
): { document: EditorDocument; invalid: boolean } {
  if (!existing)
    return { document: createEmptyEditorDocument("WIKI"), invalid: false };
  if (!value)
    return { document: createEmptyEditorDocument("WIKI"), invalid: true };
  try {
    const parsed: unknown = JSON.parse(value);
    if (!validateEditorDocument(parsed).valid)
      throw new Error("Invalid editor document");
    return { document: parsed as EditorDocument, invalid: false };
  } catch {
    return { document: createEmptyEditorDocument("WIKI"), invalid: true };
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
  const [tagNames, setTagNames] = useState((draft?.tagNames ?? []).join(", "));
  const [coverMediaId, setCoverMediaId] = useState(draft?.coverMediaId ?? null);
  const [slug, setSlug] = useState(draft?.proposedSlug ?? "");
  const [{ document: initialDocument, invalid: invalidDocument }] = useState(
    () => parseDocument(draft?.documentJson, Boolean(draft)),
  );
  const [document, setDocument] = useState(initialDocument);
  const [version, setVersion] = useState(draft?.version ?? 0);
  const [editSummary, setEditSummary] = useState("");
  const [dirty, setDirty] = useState(false);
  const changeVersion = useRef(0);
  const lastAutosaveVersion = useRef(-1);
  const [uploading, setUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const coverUploads = useEditorUploads(
    ({ mediaId }) => {
      setCoverMediaId(mediaId);
      changeVersion.current += 1;
      setDirty(true);
    },
    setCoverUploading,
    "content-image",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pageId = draft?.pageId;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useCallback(
    () =>
      startTransition(async () => {
        try {
          const savingVersion = changeVersion.current;
          if (invalidDocument)
            throw new Error(
              "Чернетка має пошкоджений формат. Збереження заблоковано, щоб не втратити її вміст.",
            );
          const common = {
            title: title.trim(),
            summary: summary.trim(),
            tagNames: tagNames
              .split(",")
              .map((name) => name.trim())
              .filter(Boolean),
            coverMediaId,
            proposedSlug: slug.trim(),
            documentJson: JSON.stringify(document),
          };
          if (!common.title || !common.proposedSlug)
            throw new Error("Вкажіть заголовок і адресу статті.");
          if (uploading || coverUploading)
            throw new Error("Дочекайтеся завершення завантаження файлів.");
          if (pageId) {
            const receipt = await saveResearchDraft({
              ...common,
              pageId,
              expectedVersion: version,
            });
            if (!receipt) throw new Error("Чернетку не збережено.");
            setVersion(receipt.version);
            if (savingVersion === changeVersion.current) setDirty(false);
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
      }),
    [
      title,
      summary,
      tagNames,
      coverMediaId,
      slug,
      document,
      uploading,
      coverUploading,
      pageId,
      version,
      invalidDocument,
      router,
    ],
  );

  useEffect(() => {
    if (
      !pageId ||
      !dirty ||
      pending ||
      uploading ||
      coverUploading ||
      invalidDocument ||
      !title.trim() ||
      !slug.trim() ||
      lastAutosaveVersion.current === changeVersion.current
    )
      return;
    const timer = window.setTimeout(() => {
      lastAutosaveVersion.current = changeVersion.current;
      save();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [
    pageId,
    dirty,
    pending,
    uploading,
    coverUploading,
    invalidDocument,
    title,
    slug,
    save,
  ]);

  const submit = (selfPublish: boolean) =>
    startTransition(async () => {
      try {
        if (invalidDocument)
          throw new Error(
            "Чернетка має пошкоджений формат. Подання заблоковано.",
          );
        if (!pageId) throw new Error("Спочатку створіть чернетку.");
        if (dirty) throw new Error("Спочатку збережіть останні зміни.");
        if (uploading || coverUploading)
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

  const changed = () => {
    changeVersion.current += 1;
    setDirty(true);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-link">
          Research Lab · редактор
        </p>
        <h1 className="mt-2 text-3xl font-semibold">
          {draft ? "Редагування чернетки" : "Нова стаття"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Правки зберігаються за версією. Після подання текст розглядає
          Guardian.
        </p>
      </header>
      <section
        aria-label="Стаття"
        className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-7"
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
        <label className="block space-y-2 text-sm">
          Теги (через кому)
          <Input
            value={tagNames}
            onChange={(event) => {
              setTagNames(event.target.value);
              changed();
            }}
            placeholder="Наприклад: штучний інтелект, дані"
          />
        </label>
        <div className="space-y-2 text-sm">
          <label htmlFor="research-cover">Обкладинка</label>
          <Input
            id="research-cover"
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) coverUploads.add([file], "image");
              event.target.value = "";
            }}
          />
          {coverMediaId ? (
            <div className="flex items-center gap-3">
              <span>Обкладинку вибрано.</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCoverMediaId(null);
                  changed();
                }}
              >
                Прибрати обкладинку
              </Button>
            </div>
          ) : null}
          <EditorUploadQueue
            uploads={coverUploads.uploads}
            onConfirmImages={coverUploads.confirmImages}
            onCancelImages={coverUploads.cancelImages}
            onDismiss={coverUploads.remove}
          />
        </div>
        {invalidDocument ? (
          <div
            role="alert"
            className="space-y-3 rounded-xl border border-destructive/40 p-4 text-destructive"
          >
            <p>
              Не вдалося прочитати збережений документ. Редагування й збереження
              заблоковано. Скопіюйте початкові дані для відновлення.
            </p>
            <Textarea
              readOnly
              value={draft?.documentJson ?? ""}
              rows={8}
              aria-label="Початкові дані пошкодженої чернетки"
            />
          </div>
        ) : (
          <DssEditor
            profile="WIKI"
            permissions={["MEDIA_UPLOAD", "CONTENT_GATE_CONFIGURE"]}
            initialDocument={document}
            onDocumentChange={(next) => {
              setDocument(next);
              changed();
            }}
            onUploadingChange={setUploading}
            ariaLabel="Редактор Research Lab"
          />
        )}
      </section>
      <div className="space-y-4 rounded-2xl border border-border p-5">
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
          <Button
            onClick={save}
            disabled={pending || uploading || coverUploading || invalidDocument}
          >
            {pending ? "Зачекайте…" : "Зберегти чернетку"}
          </Button>
          {draft ? (
            <Button
              onClick={() => submit(false)}
              disabled={
                pending ||
                uploading ||
                coverUploading ||
                dirty ||
                invalidDocument
              }
              variant="outline"
            >
              Надіслати на перевірку
            </Button>
          ) : null}
          {draft && canSelfPublish ? (
            <Button
              onClick={() => submit(true)}
              disabled={
                pending ||
                uploading ||
                coverUploading ||
                dirty ||
                invalidDocument
              }
              variant="outline"
            >
              Опублікувати власну правку
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground" role="status">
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
