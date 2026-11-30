/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/quick-settings-button.tsx
 *
 * 🎯 Purpose:
 * The administrator's "Налаштувати" button on forum pages (owner
 * 2026-11-30): name, description and order of one category or forum, with a
 * link to the full settings.
 *
 * ⚠️ Important:
 * Rendered for administrators only; the API re-checks the save.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { ArrowDown, ArrowUp, Settings2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { loadQuickSettings, saveQuickSettings } from "./quick-settings-actions";
import type { QuickSettings, QuickTarget } from "./quick-settings-model";

const field =
  "w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-violet-400";

type Form = {
  title: string;
  description: string;
  siblings: QuickSettings["siblings"];
};

export function QuickSettingsButton({
  target,
  name,
  compact = false,
}: {
  target: QuickTarget;
  /** The current title, for the accessible button name. */
  name: string;
  /** Icon only, for tight headers. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const noun = target.kind === "category" ? "категорію" : "форум";
  const label = `Налаштувати ${noun} «${name}»`;

  function show() {
    setOpen(true);
    setForm(null);
    setError(null);
    start(async () => {
      const loaded = await loadQuickSettings(target);
      if (loaded) setForm(loaded);
      else setError("Не вдалося прочитати налаштування.");
    });
  }

  function save() {
    if (!form) return;
    setError(null);
    start(async () => {
      const result = await saveQuickSettings(target, {
        title: form.title,
        description: form.description,
        order: form.siblings.map(({ id }) => id),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  const index = form?.siblings.findIndex(({ id }) => id === target.id) ?? -1;

  function move(step: -1 | 1) {
    if (!form) return;
    const siblings = [...form.siblings];
    [siblings[index], siblings[index + step]] = [
      siblings[index + step],
      siblings[index],
    ];
    setForm({ ...form, siblings });
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={(event) => {
          // Inside a <summary> a click would also fold the category.
          event.preventDefault();
          show();
        }}
        className={`inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/15 text-sm font-semibold text-slate-200 hover:border-violet-400 hover:text-white ${
          compact ? "size-8 justify-center" : "h-10 px-3"
        }`}
      >
        <Settings2 className="size-4" aria-hidden="true" />
        {compact ? null : "Налаштувати"}
      </button>
      {open ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {target.kind === "category"
                  ? "Налаштування категорії"
                  : "Налаштування форуму"}
              </DialogTitle>
              <DialogDescription>
                Назва, опис і місце серед сусідніх.
              </DialogDescription>
            </DialogHeader>
            {form ? (
              <div className="space-y-3">
                <label className="block space-y-1.5 text-sm">
                  <span className="text-slate-300">Назва *</span>
                  <input
                    className={field}
                    value={form.title}
                    onChange={(event) =>
                      setForm({ ...form, title: event.target.value })
                    }
                  />
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span className="text-slate-300">Опис</span>
                  <textarea
                    className={`${field} min-h-20`}
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                  />
                </label>
                <fieldset className="space-y-1.5 text-sm">
                  <legend className="text-slate-300">Послідовність</legend>
                  <ol
                    aria-label="Послідовність"
                    className="max-h-44 overflow-y-auto rounded-lg border border-white/10"
                  >
                    {form.siblings.map((item) => (
                      <li
                        key={item.id}
                        aria-current={
                          item.id === target.id ? "true" : undefined
                        }
                        className={`truncate px-3 py-1.5 ${
                          item.id === target.id
                            ? "bg-violet-600/30 font-semibold text-white"
                            : "text-slate-400"
                        }`}
                      >
                        {item.id === target.id ? form.title : item.title}
                      </li>
                    ))}
                  </ol>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={index <= 0}
                      onClick={() => move(-1)}
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                      Вгору
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={index < 0 || index >= form.siblings.length - 1}
                      onClick={() => move(1)}
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                      Вниз
                    </Button>
                  </div>
                </fieldset>
              </div>
            ) : error ? null : (
              <p className="text-sm text-slate-400">Завантажуємо…</p>
            )}
            {error ? (
              <p role="alert" className="text-sm text-rose-300">
                {error}
              </p>
            ) : null}
            <Link
              href={`/command-deck/community-hub?${target.kind}=${target.id}`}
              className="text-sm text-violet-300 hover:underline"
            >
              Усі налаштування в Command Deck
            </Link>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Скасувати
              </Button>
              <Button
                type="button"
                disabled={pending || !form || !form.title.trim()}
                onClick={save}
              >
                {pending && form ? "Зберігаємо…" : "Зберегти"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
