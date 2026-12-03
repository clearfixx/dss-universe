"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Asks for a link target; the editor decides how it is stored (/go for external). */
export function EditorLinkDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (url: string) => string | null;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = onSubmit(url);
    if (problem) setError(problem);
  };

  return (
    <div
      role="dialog"
      aria-label="Вставити посилання"
      className="mt-2 space-y-2 rounded-md border border-border bg-card p-3"
    >
      <label className="block space-y-1 text-sm font-medium">
        Адреса посилання
        <Input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="https://"
          autoFocus
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Зовнішні посилання відкриваються через сторінку переходу і не
        індексуються (nofollow, noindex).
      </p>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={submit}>
          Вставити
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Скасувати
        </Button>
      </div>
    </div>
  );
}
