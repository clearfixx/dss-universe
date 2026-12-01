/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/signature-switch.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Community Hub: «Дозволити підписи користувачів».
 *
 * ⚠️ Important:
 * Applies immediately; switching off hides signatures and keeps the texts.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { setSignaturesEnabled } from "@/features/forum/forum-signature-actions";

export function SignatureSwitch({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle() {
    setError(null);
    start(async () => {
      const result = await setSignaturesEnabled(!enabled);
      if (result.ok) setEnabled(result.data);
      else setError(result.error.message);
    });
  }

  return (
    <section className="mt-4 rounded-xl border border-white/[0.07] bg-card p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Дозволити підписи користувачів"
          disabled={pending}
          onClick={toggle}
          className={`relative h-5 w-9 shrink-0 rounded-full transition disabled:opacity-50 ${
            enabled ? "bg-violet-600" : "bg-white/15"
          }`}
        >
          <span
            className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${
              enabled ? "left-[1.125rem]" : "left-0.5"
            }`}
          />
        </button>
        <div>
          <h2 className="text-sm font-semibold text-white">
            Дозволити підписи користувачів
          </h2>
          <p className="text-xs text-slate-400">
            Підпис показується під дописами форуму. Якщо вимкнути, підписи
            сховаються, а тексти збережуться. Застосовується одразу.
          </p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </section>
  );
}
