"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  createLocalizationKeyAction,
  deleteLocalizationKeyAction,
  updateLocalizationKeyContextAction,
  updateLocalizationKeySourceAction,
} from "@/features/localization-center/localization-center-actions";
import { failureMessage } from "@/features/localization-center/localization-center-messages";
import type { KeyView, LocalizationOutcome } from "@/features/localization-center/localization-center-model";

/**
 * Key registry tab (LOC-04G G5). CUSTOM keys are editable and deletable with a
 * confirmation; SYSTEM keys are read-only (synchronised by the registry);
 * retired keys are read-only and cannot be restored from the browser.
 * Every write uses the token of the row the administrator saw.
 */
export function KeyRegistry({ keys }: { keys: KeyView[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newContext, setNewContext] = useState("");

  function run<T>(action: () => Promise<LocalizationOutcome<T>>, success: string) {
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setNotice(success);
        router.refresh();
      } else {
        setNotice(failureMessage(result.failure));
      }
    });
  }

  return (
    <div className="space-y-6">
      <form
        aria-label="Новий ключ"
        className="grid gap-3 rounded-card border border-border bg-card p-5 md:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          run(
            () =>
              createLocalizationKeyAction({
                key: newKey,
                sourceUk: newSource,
                context: newContext || null,
              }),
            "Ключ створено.",
          );
          setNewKey("");
          setNewSource("");
          setNewContext("");
        }}
      >
        <input aria-label="Ключ" value={newKey} onChange={(e) => setNewKey(e.target.value)} maxLength={200} required placeholder="namespace.key" className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        <input aria-label="Джерело (uk)" value={newSource} onChange={(e) => setNewSource(e.target.value)} maxLength={2000} required placeholder="Текст джерела" className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        <input aria-label="Контекст" value={newContext} onChange={(e) => setNewContext(e.target.value)} maxLength={300} placeholder="Контекст (необов'язково)" className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        <button type="submit" disabled={pending} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">Створити ключ</button>
      </form>

      {notice ? <p role="status" className="rounded-md border border-border bg-card px-4 py-3 text-sm">{notice}</p> : null}

      <ul className="divide-y divide-border rounded-card border border-border bg-card">
        {keys.map((item) => (
          <KeyRow
            key={`${item.key}:${item.generationId}:${item.version}`}
            item={item}
            disabled={pending}
            onSave={(sourceUk, context) => {
              const sourceChanged = item.origin === "CUSTOM" && sourceUk !== item.sourceUk;
              const contextChanged = (context || null) !== (item.context || null);
              if (!sourceChanged && !contextChanged) return;
              // Source first, then context with the version the source write returned.
              startTransition(async () => {
                setNotice(null);
                let generationId = item.generationId;
                let version = item.version;
                if (sourceChanged) {
                  const first = await updateLocalizationKeySourceAction({ key: item.key, sourceUk, expectedGenerationId: generationId, expectedVersion: version });
                  if (!first.ok) return setNotice(failureMessage(first.failure));
                  generationId = first.data.generationId;
                  version = first.data.version;
                }
                if (contextChanged) {
                  const second = await updateLocalizationKeyContextAction({ key: item.key, context: context || null, expectedGenerationId: generationId, expectedVersion: version });
                  if (!second.ok) return setNotice(failureMessage(second.failure));
                }
                setNotice("Зміни ключа збережено.");
                router.refresh();
              });
            }}
            onDelete={() => {
              const count = item.translations.length;
              const confirmed = window.confirm(
                `Видалити ключ ${item.key}? Буде видалено переклади: ${count}. Дію не можна скасувати.`,
              );
              if (!confirmed) return;
              run(
                () => deleteLocalizationKeyAction({ key: item.key, expectedGenerationId: item.generationId, expectedVersion: item.version }),
                "Ключ видалено.",
              );
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function KeyRow({
  item,
  disabled,
  onSave,
  onDelete,
}: {
  item: KeyView;
  disabled: boolean;
  onSave: (sourceUk: string, context: string) => void;
  onDelete: () => void;
}) {
  const [source, setSource] = useState(item.sourceUk);
  const [context, setContext] = useState(item.context ?? "");
  const retired = item.retiredAt !== null;
  const editable = item.origin === "CUSTOM" && !retired;

  return (
    <li className="space-y-2 p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-mono">{item.key}</span>
        <span>{item.namespace}</span>
        <span className="rounded bg-muted px-2 py-0.5">{item.origin}</span>
        {retired ? <span className="rounded bg-muted px-2 py-0.5">Архівовано</span> : null}
      </div>
      <textarea
        aria-label={`Джерело: ${item.key}`}
        value={source}
        onChange={(e) => setSource(e.target.value)}
        disabled={disabled || !editable}
        rows={2}
        maxLength={2000}
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm disabled:opacity-70"
      />
      <div className="flex flex-wrap gap-2">
        <input
          aria-label={`Контекст: ${item.key}`}
          value={context}
          onChange={(e) => setContext(e.target.value)}
          disabled={disabled || !editable}
          maxLength={300}
          className="min-w-[200px] flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm disabled:opacity-70"
        />
        {editable ? (
          <>
            <button type="button" disabled={disabled} onClick={() => onSave(source, context)} className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50">Зберегти</button>
            <button type="button" disabled={disabled} onClick={onDelete} className="rounded-md border border-border px-3 py-1.5 text-sm text-destructive disabled:opacity-50">Видалити</button>
          </>
        ) : (
          <span className="self-center text-xs text-muted-foreground">
            {retired ? "Архівований ключ лише для читання." : "Системний ключ: джерело синхронізується з реєстром."}
          </span>
        )}
      </div>
    </li>
  );
}
