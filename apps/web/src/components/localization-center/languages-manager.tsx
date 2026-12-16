"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  createLocalizationLanguageAction,
  loadLanguageDeletionPreviewAction,
  renameLocalizationLanguageAction,
  setLocalizationLanguageActiveAction,
} from "@/features/localization-center/localization-center-actions";
import { failureMessage } from "@/features/localization-center/localization-center-messages";
import type {
  DeletionPreviewView,
  LanguageView,
  LocalizationOutcome,
} from "@/features/localization-center/localization-center-model";

import { LanguageFlag } from "./language-flag";

/**
 * Languages tab (LOC-04G G3). Every write sends the token of the row the
 * administrator saw. A conflict is shown as a message; the row is never
 * overwritten silently. The primary language cannot be renamed or deactivated
 * here, and the UI offers no physical deletion: deletion is a read-only preview.
 */
export function LanguagesManager({ languages }: { languages: LanguageView[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<DeletionPreviewView | null>(null);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");

  function run<T>(
    action: () => Promise<LocalizationOutcome<T>>,
    success: string,
    onSuccess?: (data: T) => void,
  ) {
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        onSuccess?.(result.data);
        setNotice(success);
        router.refresh();
      } else {
        setNotice(failureMessage(result.failure));
      }
    });
  }

  function onCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(
      () => createLocalizationLanguageAction({ code: newCode, name: newName }),
      "Мову створено. Вона неактивна, доки її не ввімкнуто.",
      () => {
        setNewCode("");
        setNewName("");
      },
    );
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={onCreate}
        aria-label="Нова мова"
        className="grid gap-3 rounded-card border border-border bg-card p-5 md:grid-cols-[180px_1fr_auto]"
      >
        <label className="flex flex-col gap-1 text-sm">
          Код локалі
          <input
            value={newCode}
            onChange={(event) => setNewCode(event.target.value)}
            maxLength={16}
            required
            className="rounded-md border border-border bg-background px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Назва
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            maxLength={80}
            required
            className="rounded-md border border-border bg-background px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          Створити мову
        </button>
      </form>

      {notice ? (
        <p role="status" className="rounded-md border border-border bg-card px-4 py-3 text-sm">
          {notice}
        </p>
      ) : null}

      <ul className="divide-y divide-border rounded-card border border-border bg-card">
        {languages.map((language) => (
          <LanguageRow
            key={language.code}
            language={language}
            disabled={pending}
            onRename={(name) =>
              run(
                () =>
                  renameLocalizationLanguageAction({
                    code: language.code,
                    name,
                    expectedGenerationId: language.generationId,
                    expectedVersion: language.version,
                  }),
                "Назву збережено.",
              )
            }
            onToggle={() =>
              run(
                () =>
                  setLocalizationLanguageActiveAction({
                    code: language.code,
                    active: !language.isActive,
                    expectedGenerationId: language.generationId,
                    expectedVersion: language.version,
                  }),
                language.isActive ? "Мову вимкнено." : "Мову ввімкнено.",
              )
            }
            onPreview={() => {
              setNotice(null);
              startTransition(async () => {
                const result = await loadLanguageDeletionPreviewAction(language.code);
                if (result.ok) setPreview(result.data);
                else setNotice(failureMessage(result.failure));
              });
            }}
          />
        ))}
      </ul>

      {preview ? (
        <section
          aria-label={`Наслідки видалення: ${preview.name}`}
          className="rounded-card border border-border bg-card p-5 text-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Наслідки видалення: {preview.name}</h2>
            <button type="button" onClick={() => setPreview(null)} className="text-muted-foreground underline">
              Закрити
            </button>
          </div>
          <p className="mt-2 text-muted-foreground">
            Переклади, які буде видалено: {preview.translationCount}. Фізичне видалення мов у цьому
            інтерфейсі недоступне.
          </p>
          {preview.blockers.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {preview.blockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function LanguageRow({
  language,
  disabled,
  onRename,
  onToggle,
  onPreview,
}: {
  language: LanguageView;
  disabled: boolean;
  onRename: (name: string) => void;
  onToggle: () => void;
  onPreview: () => void;
}) {
  const [name, setName] = useState(language.name);
  const locked = language.isPrimary;

  return (
    <li className="grid items-center gap-3 p-4 md:grid-cols-[auto_1fr_auto_auto_auto]">
      <div className="flex items-center gap-3">
        <LanguageFlag code={language.code} />
        <span className="font-mono text-xs text-muted-foreground">{language.code}</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          aria-label={`Назва: ${language.code}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={disabled || locked}
          maxLength={80}
          className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => onRename(name)}
          disabled={disabled || locked || name.trim() === language.name}
          className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          Зберегти назву
        </button>
      </div>
      <span className="text-xs text-muted-foreground">
        {locked ? "Основна мова" : language.isActive ? "Активна" : "Неактивна"}
      </span>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled || locked}
        className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
      >
        {language.isActive ? "Вимкнути" : "Увімкнути"}
      </button>
      <button
        type="button"
        onClick={onPreview}
        disabled={disabled}
        className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
      >
        Наслідки видалення
      </button>
    </li>
  );
}
