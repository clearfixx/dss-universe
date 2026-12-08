"use client";

import { Badge } from "@/components/ui/badge";

import { toHex } from "./color-math";
import { type PaletteValues } from "./palettes";
import { evaluatePairs, type PairKind } from "./pairs";
import { resolveToken } from "./resolve";

const KIND_LABEL: Record<PairKind, string> = { text: "Text (AA 4.5:1)", "large-text": "Large text", nontext: "Non-text, identifies a control (3:1)", decorative: "Decorative (not required)", surface: "Surface separation (informative)" };

export function Inspector({ values, title }: { values: PaletteValues; title: string }) {
  const results = evaluatePairs(values);
  const problems = results.filter((result) => result.problem);
  const kinds: PairKind[] = ["text", "nontext", "decorative", "surface"];
  return (
    <div className="flex flex-col gap-4" data-testid="lab-inspector" aria-label={`Contrast inspector: ${title}`}>
      <p className="text-sm" data-testid="lab-problem-count">{problems.length === 0 ? "No failing combinations." : `${problems.length} combination${problems.length === 1 ? "" : "s"} below the required ratio.`}</p>
      <p className="text-xs text-muted-foreground">WCAG 2.2 relative luminance. Translucent colours are composited on the actual surface. Colours are never adjusted automatically.</p>
      {kinds.map((kind) => (
        <section key={kind} className="flex flex-col gap-1.5" aria-label={KIND_LABEL[kind]}>
          <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{KIND_LABEL[kind]}</h3>
          {results.filter((result) => result.pair.kind === kind).map(({ pair, grade, problem }) => {
            const fg = resolveToken(values, pair.fg);
            const bg = resolveToken(values, pair.bg);
            return (
              <div key={pair.id} className="flex flex-col gap-1.5 rounded-md bg-muted/40 p-2 text-xs" data-testid={`pair-${pair.id}`} data-problem={problem || undefined}>
                <div className="flex items-center gap-2">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-sm text-[11px] font-semibold ring-1 ring-card-outline" style={{ color: fg ? toHex(fg) : undefined, background: bg ? toHex(bg) : undefined }}>Aa</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm">{pair.label}</span><span className="block truncate text-muted-foreground"><code>{pair.fg}</code> on <code>{pair.bg}</code></span></span>
                  <span className="shrink-0 text-right text-sm tabular-nums">{grade ? `${grade.ratio.toFixed(2)}:1` : "n/a"}</span>
                </div>
                {kind !== "decorative" && kind !== "surface" && grade && (
                  <div className="flex flex-wrap gap-1.5">
                    {kind === "text" && <><Badge variant={grade.aa ? "success" : "destructive"}>AA {grade.aa ? "pass" : "fail"}</Badge><Badge variant={grade.aaa ? "success" : "secondary"}>AAA {grade.aaa ? "pass" : "no"}</Badge><Badge variant={grade.aaLarge ? "success" : "destructive"}>Large AA {grade.aaLarge ? "pass" : "fail"}</Badge><Badge variant={grade.aaaLarge ? "success" : "secondary"}>Large AAA {grade.aaaLarge ? "pass" : "no"}</Badge></>}
                    {kind === "nontext" && <Badge variant={grade.nonText ? "success" : "destructive"}>3:1 {grade.nonText ? "pass" : "fail"}</Badge>}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
