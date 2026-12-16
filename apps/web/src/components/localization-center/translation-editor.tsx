"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";

import { saveLocalizationTranslationAction } from "@/features/localization-center/localization-center-actions";
import type { KeyView, TranslationView } from "@/features/localization-center/localization-center-model";
import { failureMessage, conflictMessage } from "@/features/localization-center/localization-center-messages";
import { previewIcu, sampleValuesFor } from "@/features/localization-center/icu-preview";
import { useReportDirty } from "./dirty-guard";
import {
  acceptServerState,
  buildSaveInput,
  createRequestGuard,
  stateAfterFailure,
  type EditorBase,
  type EditorState,
} from "@/features/localization-center/localization-translation-editor-model";

/**
 * Right-hand editor (LOC-04G G4). Mounted once per key and locale, so a switch
 * starts from a clean state. The draft is never discarded on conflict, and the
 * server's token is adopted only after an explicit editor decision.
 */
export function TranslationEditor({
  locale,
  keyRecord,
}: {
  locale: string;
  keyRecord: KeyView;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const guard = useRef(createRequestGuard());

  const existing: TranslationView | null =
    keyRecord.translations.find((translation) => translation.locale === locale) ?? null;
  const serverSnapshot = useMemo(
    () => ({
      keyGenerationId: keyRecord.generationId,
      sourceVersion: keyRecord.sourceVersion,
      translationGenerationId: existing?.generationId ?? null,
      translationVersion: existing?.version ?? null,
    }),
    [keyRecord, existing],
  );

  const [base, setBase] = useState<EditorBase>(serverSnapshot);
  const [draft, setDraft] = useState(existing?.value ?? "");
  const [state, setState] = useState<EditorState>({ phase: "idle" });
  const [sourceReviewed, setSourceReviewed] = useState(false);

  const values = sampleValuesFor(keyRecord.sourceUk);
  const preview = previewIcu(locale, draft, values);
  const dirty = draft !== (existing?.value ?? "");
  useReportDirty(dirty);

  function save() {
    const requestId = guard.current.begin();
    setState({ phase: "saving" });
    startTransition(async () => {
      const result = await saveLocalizationTranslationAction({
        ...buildSaveInput({ locale, value: draft, base }),
        key: keyRecord.key,
      });
      if (!guard.current.isCurrent(requestId)) return;
      if (result.ok) {
        setBase({
          keyGenerationId: base.keyGenerationId,
          sourceVersion: base.sourceVersion,
          translationGenerationId: result.data.generationId,
          translationVersion: result.data.version,
        });
        setState({ phase: "saved", translation: result.data });
        router.refresh();
      } else {
        setState(stateAfterFailure(result.failure, draft));
      }
    });
  }

  /** Explicit decision: adopt the freshly loaded server state as the new base. */
  function adoptServerVersion() {
    if (state.phase !== "conflict") return;
    const accepted = acceptServerState(state, serverSnapshot, { sourceReviewed });
    setBase(accepted.base);
    setState({ phase: "idle" });
  }

  const conflict = state.phase === "conflict" ? state : null;
  const canSave =
    !pending &&
    dirty &&
    preview.ok &&
    (!conflict || !conflict.needsSourceReview || sourceReviewed) &&
    keyRecord.retiredAt === null;

  return (
    <section aria-label={`Редактор: ${keyRecord.key}`} className="space-y-4">
      <div>
        <p className="font-mono text-xs text-muted-foreground">{keyRecord.key}</p>
        <p className="mt-1 text-sm text-muted-foreground">Джерело (українська)</p>
        <p className="mt-1 rounded-md bg-muted px-3 py-2 text-sm" data-testid="source-uk">
          {keyRecord.sourceUk}
        </p>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Переклад ({locale})
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          maxLength={2000}
          disabled={keyRecord.retiredAt !== null}
          className="rounded-md border border-border bg-background px-3 py-2 disabled:opacity-60"
        />
      </label>

      <div aria-live="polite" className="text-sm">
        {preview.ok ? (
          <p>
            Попередній перегляд: <span data-testid="icu-preview">{preview.text}</span>
          </p>
        ) : (
          <p role="alert" className="text-destructive">
            {preview.reason}
          </p>
        )}
      </div>

      {state.phase === "saved" ? (
        <p role="status" className="text-sm">Переклад збережено.</p>
      ) : null}

      {state.phase === "failed" ? (
        <p role="alert" className="text-sm">{failureMessage(state.failure)}</p>
      ) : null}

      {conflict ? (
        <section role="alert" className="space-y-3 rounded-card border border-border bg-card p-4 text-sm">
          <p>{conflictMessage(conflict.reason)}</p>
          <div className="grid gap-2 md:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Ваша чернетка (не збережено)</p>
              <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted px-2 py-1">{conflict.localDraft}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Значення, завантажене на цій сторінці (може бути застарілим)</p>
              <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted px-2 py-1">
                {existing?.value ?? "(перекладу ще немає)"}
              </p>
            </div>
          </div>
          {conflict.needsSourceReview ? (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={sourceReviewed}
                onChange={(event) => setSourceReviewed(event.target.checked)}
              />
              Я переглянув нове українське джерело
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => router.refresh()} className="rounded-md border border-border px-3 py-1.5">
              Завантажити актуальну версію
            </button>
            <button
              type="button"
              onClick={adoptServerVersion}
              disabled={conflict.needsSourceReview && !sourceReviewed}
              className="rounded-md border border-border px-3 py-1.5 disabled:opacity-50"
            >
              Використати актуальну як основу
            </button>
          </div>
        </section>
      ) : null}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={save}
          disabled={!canSave}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          Зберегти
        </button>
        <button
          type="button"
          onClick={() => setDraft(existing?.value ?? "")}
          disabled={!dirty || pending}
          className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
        >
          Скасувати зміни
        </button>
      </div>
    </section>
  );
}
