/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/trash-retention-card.tsx
 *
 * 🎯 Purpose:
 * How long the forum trash keeps removed topics and replies (owner
 * 2026-12-01); 0, the default, keeps them forever.
 *
 * ⚠️ Important:
 * Only the platform owner may change it: expiry erases content for good.
 * Saved separately from «Зберегти зміни» and applies immediately.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { saveForumTrashRetention } from "@/features/forum/forum-actions";

export function TrashRetentionCard({
  initial,
  canManage,
}: {
  initial: number;
  canManage: boolean;
}) {
  const [value, setValue] = useState(String(initial));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const days = Number(value);
  const invalid =
    !value.trim() || !Number.isInteger(days) || days < 0 || days > 365;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveForumTrashRetention(days);
      setMessage(
        result.ok
          ? { ok: true, text: "Збережено." }
          : { ok: false, text: result.error.message },
      );
    });
  }

  return (
    <section
      aria-labelledby="trash-retention-title"
      className="mt-4 space-y-3 rounded-xl border border-white/[0.07] bg-card p-4"
    >
      <h2
        id="trash-retention-title"
        className="text-sm font-semibold text-white"
      >
        Зберігання в кошику форуму
      </h2>
      <p className="text-xs text-slate-400">
        Після цього строку вміст видалених тем і дописів стирається назавжди. 0
        вимикає автоочищення. Строк рахується не раніше дня ввімкнення, тому
        одразу після нього нічого не зникне.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-slate-300">Зберігати, днів</span>
          <input
            type="number"
            min={0}
            max={365}
            value={value}
            disabled={!canManage}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 w-28 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white disabled:opacity-60"
          />
        </label>
        {canManage ? (
          <Button
            type="button"
            size="sm"
            disabled={pending || invalid}
            onClick={save}
          >
            Зберегти строк
          </Button>
        ) : (
          <p className="text-xs text-amber-300">
            Змінювати може лише власник платформи.
          </p>
        )}
      </div>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-emerald-300" : "text-rose-300"}`}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
