/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Settings
 * 📄 File: apps/web/src/features/settings/birthday-settings.tsx
 *
 * 🎯 Purpose:
 * The member's birthday: day and month only, shown to others only with
 * consent (owner 2026-11-30).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { saveBirthday } from "./birthday-actions";

const MONTHS = [
  "січня",
  "лютого",
  "березня",
  "квітня",
  "травня",
  "червня",
  "липня",
  "серпня",
  "вересня",
  "жовтня",
  "листопада",
  "грудня",
];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const select =
  "h-9 w-full rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white";

export function BirthdaySettingsForm({
  initial,
}: {
  initial: { day: number | null; month: number | null; visible: boolean };
}) {
  const [day, setDay] = useState(initial.day ?? 0);
  const [month, setMonth] = useState(initial.month ?? 0);
  const [visible, setVisible] = useState(initial.visible);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const days = month ? DAYS_IN_MONTH[month - 1] : 31;
  const partial = Boolean(day) !== Boolean(month) || day > days;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveBirthday({
        day: day || null,
        month: month || null,
        visible,
      });
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setVisible(result.visible);
      setMessage({ ok: true, text: "Збережено." });
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm">
          <span className="text-slate-300">День</span>
          <select
            className={select}
            value={day}
            onChange={(event) => setDay(Number(event.target.value))}
          >
            <option value={0}>—</option>
            {Array.from({ length: days }, (_, index) => index + 1).map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-slate-300">Місяць</span>
          <select
            className={select}
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
          >
            <option value={0}>—</option>
            {MONTHS.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          className="size-4 accent-violet-500"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Показувати мій день народження в блоці іменинників
      </label>
      <p className="text-xs text-slate-500">
        Рік народження не зберігається. Щоб прибрати дату, оберіть «—» в обох
        полях.
      </p>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-emerald-300" : "text-rose-300"}`}
        >
          {message.text}
        </p>
      ) : null}
      <Button type="button" onClick={save} disabled={pending || partial}>
        {pending ? "Зберігаємо…" : "Зберегти дату"}
      </Button>
    </div>
  );
}
