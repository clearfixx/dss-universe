/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/section-quick-controls.tsx
 *
 * 🎯 Purpose:
 * The key and lock buttons on a forum row (owner 2026-11-30): who sees the
 * forum, and whether it is read-only.
 *
 * ⚠️ Important:
 * Rendered for administrators only; the API re-checks every save.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { KeyRound, Lock, LockOpen } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { AUDIENCE_LEVELS, type AudienceLevel } from "./section-access-model";
import {
  loadSectionAudience,
  setSectionAudience,
  setSectionReadOnly,
} from "./section-quick-actions";

function IconButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className={`flex size-8 items-center justify-center rounded-lg border hover:border-violet-400 hover:text-white ${
        pressed
          ? "border-amber-400/60 text-amber-300"
          : "border-white/15 text-slate-400"
      }`}
    >
      {children}
    </button>
  );
}

export function SectionQuickControls({
  forumId,
  title,
  readOnly,
}: {
  forumId: string;
  title: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"access" | "lock" | null>(null);
  const [level, setLevel] = useState<AudienceLevel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const named = `«${title}»`;

  function showAccess() {
    setDialog("access");
    setLevel(null);
    setError(null);
    start(async () => {
      const current = await loadSectionAudience(forumId);
      if (current) setLevel(current);
      else setError("Не вдалося прочитати доступ.");
    });
  }

  function save(run: () => ReturnType<typeof setSectionReadOnly>) {
    setError(null);
    start(async () => {
      const result = await run();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDialog(null);
      router.refresh();
    });
  }

  return (
    <span className="relative z-10 flex gap-1.5">
      <IconButton label={`Доступ до форуму ${named}`} onClick={showAccess}>
        <KeyRound className="size-4" aria-hidden="true" />
      </IconButton>
      <IconButton
        label={`Лише читання у форумі ${named}`}
        pressed={readOnly}
        onClick={() => {
          setError(null);
          setDialog("lock");
        }}
      >
        {readOnly ? (
          <Lock className="size-4" aria-hidden="true" />
        ) : (
          <LockOpen className="size-4" aria-hidden="true" />
        )}
      </IconButton>
      {dialog ? (
        <Dialog open onOpenChange={(open) => !open && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {dialog === "access"
                  ? "Хто бачить форум"
                  : readOnly
                    ? "Дозволити писати?"
                    : "Увімкнути «лише читання»?"}
              </DialogTitle>
              <DialogDescription>
                {dialog === "access"
                  ? `${named}. Підфоруми без власних прав успадковують ці. Закрита категорія обмежує доступ додатково.`
                  : readOnly
                    ? `${named}. Учасники знову зможуть створювати теми й відповідати, якщо мають на це права.`
                    : `${named}. Писати зможе лише команда: модератори форуму, супермодератори та адміністратори.`}
              </DialogDescription>
            </DialogHeader>
            {dialog === "access" ? (
              level ? (
                <fieldset className="space-y-1">
                  <legend className="sr-only">Хто бачить форум</legend>
                  {AUDIENCE_LEVELS.map((option) => (
                    <label
                      key={option.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-600/20"
                    >
                      <input
                        type="radio"
                        name={`audience-${forumId}`}
                        className="accent-violet-500"
                        checked={level === option.id}
                        onChange={() => setLevel(option.id)}
                      />
                      {option.label}
                    </label>
                  ))}
                </fieldset>
              ) : error ? null : (
                <p className="text-sm text-slate-400">Завантажуємо…</p>
              )
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-rose-300">
                {error}
              </p>
            ) : null}
            {dialog === "access" ? (
              <Link
                href={`/command-deck/community-hub?forum=${forumId}`}
                className="text-sm text-violet-300 hover:underline"
              >
                Детальна матриця прав у Command Deck
              </Link>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialog(null)}
              >
                Скасувати
              </Button>
              <Button
                type="button"
                disabled={pending || (dialog === "access" && !level)}
                onClick={() =>
                  save(() =>
                    dialog === "access"
                      ? setSectionAudience(forumId, level!)
                      : setSectionReadOnly(forumId, !readOnly),
                  )
                }
              >
                {dialog === "access"
                  ? "Зберегти"
                  : readOnly
                    ? "Дозволити"
                    : "Увімкнути"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </span>
  );
}
