"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { isHexColor, toHex } from "./color-math";
import { TOKENS, TOKEN_GROUPS, referenceOf, type PaletteValues } from "./palettes";
import { isValidValue } from "./storage";
import { resolveToken } from "./resolve";

function pickerValue(values: PaletteValues, id: string): string {
  const color = resolveToken(values, id);
  return color ? toHex({ ...color, a: 1 }) : toHex({ r: 0, g: 0, b: 0, a: 1 });
}

export function TokenEditor({ values, source, onChange }: { values: PaletteValues; source: PaletteValues; onChange: (id: string, value: string) => void }) {
  return (
    <div className="flex flex-col gap-5" data-testid="lab-editor">
      {TOKEN_GROUPS.map((group) => (
        <section key={group.id} aria-label={group.label} className="flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{group.label}</h3>
          {TOKENS.filter((token) => token.group === group.id).map((token) => {
            const value = values[token.id]!;
            const changed = value !== source[token.id];
            const reference = referenceOf(value);
            const resolved = resolveToken(values, token.id);
            return (
              <div key={token.id} className="flex flex-col gap-1.5 rounded-md bg-muted/40 p-2" data-testid={`token-${token.id}`} data-changed={changed || undefined}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium" title={token.description}>{token.label}</span>
                  {changed && <span aria-label="Changed" title="Changed from the source palette" className="size-2 shrink-0 rounded-full bg-primary" data-testid={`changed-${token.id}`} />}
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Reset ${token.label}`} disabled={!changed} onClick={() => onChange(token.id, source[token.id]!)}><RotateCcw /></Button>
                </div>
                <p className="text-xs text-muted-foreground"><code>--{token.id}</code> · {token.description}</p>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label={`${token.label} picker`} value={pickerValue(values, token.id)} onChange={(event) => onChange(token.id, event.target.value)} className="size-8 shrink-0 cursor-pointer rounded-sm border-0 bg-transparent p-0" />
                  <Input aria-label={`${token.label} value`} spellCheck={false} className="h-8 font-mono text-xs" defaultValue={value} key={value} aria-invalid={!isValidValue(value) || undefined}
                    onBlur={(event) => { const next = event.target.value.trim(); if (next === value) return; if (isHexColor(next)) onChange(token.id, next.toLowerCase()); else { event.target.value = value; } }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                </div>
                {reference && <p className={cn("text-xs text-muted-foreground")}>Derived from <code>--{reference}</code> → <code data-testid={`resolved-${token.id}`}>{resolved ? toHex(resolved) : "unresolved"}</code></p>}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
