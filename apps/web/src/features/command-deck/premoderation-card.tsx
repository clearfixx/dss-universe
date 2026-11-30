/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/premoderation-card.tsx
 *
 * 🎯 Purpose:
 * Premoderation of one forum (owner 2026-11-30): off, newcomers or all.
 *
 * ⚠️ Important:
 * Saved separately from «Зберегти зміни» and applies immediately.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { savePremoderation } from "@/features/forum/forum-premoderation-actions";
import type { ForumPremoderationMode } from "@/gql/graphql";

const MODES: ReadonlyArray<{ id: ForumPremoderationMode; label: string }> = [
  { id: "OFF", label: "Вимкнено" },
  { id: "NEWCOMERS", label: "Лише новачки" },
  { id: "ALL", label: "Усі учасники" },
];

export function PremoderationCard({
  forumId,
  initial,
}: {
  forumId: string;
  initial: { mode: ForumPremoderationMode; threshold: number };
}) {
  const [mode, setMode] = useState(initial.mode);
  const [threshold, setThreshold] = useState(initial.threshold);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const invalid =
    !Number.isInteger(threshold) || threshold < 1 || threshold > 100;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await savePremoderation(forumId, mode, threshold);
      setMessage(
        result.ok
          ? { ok: true, text: "Збережено." }
          : { ok: false, text: result.error.message },
      );
    });
  }

  return (
    <section
      aria-labelledby="premoderation-title"
      className="mt-4 space-y-3 rounded-xl border border-white/[0.07] bg-card p-4"
    >
      <h2 id="premoderation-title" className="text-sm font-semibold text-white">
        Премодерація форуму
      </h2>
      <p className="text-xs text-slate-400">
        Нові теми й відповіді з’являються лише після схвалення. Модератори
        форуму й адміни пишуть без перевірки. Застосовується одразу.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-slate-300">Хто чекає на перевірку</span>
          <select
            className="h-9 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
            value={mode}
            onChange={(event) =>
              setMode(event.target.value as ForumPremoderationMode)
            }
          >
            {MODES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {mode === "NEWCOMERS" ? (
          <label className="space-y-1 text-sm">
            <span className="block text-slate-300">
              Новачок: менше стількох дописів
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="h-9 w-28 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
            />
          </label>
        ) : null}
        <Button
          type="button"
          size="sm"
          disabled={pending || (mode === "NEWCOMERS" && invalid)}
          onClick={save}
        >
          Зберегти премодерацію
        </Button>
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
