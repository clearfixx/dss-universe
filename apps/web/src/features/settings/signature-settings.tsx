/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Settings
 * 📄 File: apps/web/src/features/settings/signature-settings.tsx
 *
 * 🎯 Purpose:
 * The member's forum signature, with the reason when it is banned.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveOwnSignature } from "@/features/forum/forum-signature-actions";

const MAX_LENGTH = 200;
const MAX_LINES = 3;

const until = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Kyiv",
});

export function SignatureSettingsForm({
  initial,
}: {
  initial: {
    text: string;
    enabled: boolean;
    ban?: { reason: string; expiresAt?: unknown } | null;
  };
}) {
  const [text, setText] = useState(initial.text);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const locked = Boolean(initial.ban) || !initial.enabled;
  const lines = text.split("\n").filter((line) => line.trim()).length;
  const invalid = lines > MAX_LINES || text.trim().length > MAX_LENGTH;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveOwnSignature(text);
      if (!result.ok) {
        setMessage({ ok: false, text: result.error.message });
        return;
      }
      setText(result.data);
      setMessage({ ok: true, text: "Збережено." });
    });
  }

  return (
    <div className="space-y-3">
      {initial.ban ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
        >
          Ваш підпис заборонено{" "}
          {initial.ban.expiresAt
            ? `до ${until.format(new Date(initial.ban.expiresAt as string))}`
            : "безстроково"}
          . Причина: {initial.ban.reason}
        </p>
      ) : null}
      {!initial.enabled ? (
        <p className="text-sm text-amber-300">
          Підписи зараз вимкнені адміністрацією. Ваш текст збережено.
        </p>
      ) : null}
      <label className="block space-y-1 text-sm">
        <span className="sr-only">Підпис на форумі</span>
        <Textarea
          value={text}
          disabled={locked}
          rows={3}
          onChange={(event) => setText(event.target.value)}
          placeholder="Коротко під вашими дописами"
        />
      </label>
      <p className={`text-xs ${invalid ? "text-rose-300" : "text-slate-500"}`}>
        {text.trim().length} / {MAX_LENGTH} символів, не більше {MAX_LINES}{" "}
        рядків. Лише текст: посилання не будуть клікабельними.
      </p>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-emerald-300" : "text-rose-300"}`}
        >
          {message.text}
        </p>
      ) : null}
      <Button
        type="button"
        onClick={save}
        disabled={locked || pending || invalid}
      >
        {pending ? "Зберігаємо…" : "Зберегти підпис"}
      </Button>
    </div>
  );
}
