/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/auto-hide-card.tsx
 *
 * 🎯 Purpose:
 * How many different members' reports hide a forum post (owner
 * 2026-11-30); 0 turns auto-hiding off.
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
import { saveAutoHideThreshold } from "@/features/forum/forum-report-actions";

export function AutoHideCard({ initial }: { initial: number }) {
  const [value, setValue] = useState(String(initial));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const threshold = Number(value);
  const invalid =
    !value.trim() ||
    !Number.isInteger(threshold) ||
    threshold < 0 ||
    threshold > 50;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveAutoHideThreshold(threshold);
      setMessage(
        result.ok
          ? { ok: true, text: "Збережено." }
          : { ok: false, text: result.error.message },
      );
    });
  }

  return (
    <section
      aria-labelledby="auto-hide-title"
      className="mt-4 space-y-3 rounded-xl border border-white/[0.07] bg-card p-4"
    >
      <h2 id="auto-hide-title" className="text-sm font-semibold text-white">
        Автоприховування за скаргами
      </h2>
      <p className="text-xs text-slate-400">
        Враховуються скарги акаунтів, старших за 7 днів. Дописи модераторів і
        адміністраторів лише потрапляють у чергу. 0 вимикає функцію.
        Застосовується до наступних скарг.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-slate-300">
            Приховувати після скарг від стількох людей
          </span>
          <input
            type="number"
            min={0}
            max={50}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 w-28 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
          />
        </label>
        <Button
          type="button"
          size="sm"
          disabled={pending || invalid}
          onClick={save}
        >
          Зберегти поріг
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
