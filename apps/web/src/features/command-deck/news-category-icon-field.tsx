"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-category-icon-field.tsx
 *
 * 🎯 Purpose:
 * Icon picker for a News category: a searchable grid of lucide-react icons,
 * stored by its kebab-case name.
 *
 * ⚠️ Important:
 * Only names from the lucide-react catalogue can be chosen. A stored name that
 * the catalogue no longer has renders a neutral placeholder, never a crash.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { DynamicIcon, iconNames } from "lucide-react/dynamic";
import { X } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

import { field } from "./community-hub-admin-kit";

const LIMIT = 96;

function Glyph({ name, className }: { name: string; className?: string }) {
  return (
    <DynamicIcon
      name={name as (typeof iconNames)[number]}
      className={className}
      aria-hidden="true"
      fallback={() => <span className={className} aria-hidden="true" />}
    />
  );
}

export function NewsCategoryIconField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (name: string) => void;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? iconNames.filter((name) => name.includes(q)) : iconNames;
    return list.slice(0, LIMIT);
  }, [query]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-md border border-border">
          {value ? (
            <Glyph name={value} className="size-5" />
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {value || "Без іконки"}
        </span>
        {value ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            <X className="size-3.5" aria-hidden="true" /> Прибрати
          </Button>
        ) : null}
      </div>
      <label htmlFor={searchId} className="block text-xs text-muted-foreground">
        Пошук іконки
      </label>
      <input
        id={searchId}
        className={field}
        placeholder="Напр. newspaper"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div role="group" aria-label="Іконки" className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto">
        {matches.map((name) => (
          <button
            key={name}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={name === value}
            onClick={() => onChange(name)}
            className={`flex size-9 items-center justify-center rounded-md border focus-visible:ring-2 focus-visible:ring-ring ${
              name === value ? "border-primary bg-secondary" : "border-transparent hover:bg-secondary"
            }`}
          >
            <Glyph name={name} className="size-4" />
          </button>
        ))}
      </div>
      {matches.length === 0 ? (
        <p className="text-xs text-muted-foreground">Нічого не знайдено.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
