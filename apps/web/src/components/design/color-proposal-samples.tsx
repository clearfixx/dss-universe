"use client";

import { semanticTokens } from "@dss/design-system";
import { useEffect, useState, type CSSProperties } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DesignScope, type DesignRevision } from "@/components/ui/design-scope";
import { cn } from "@/lib/utils";

import preview from "./color-proposal.json";

type Kind = "text" | "chip" | "alert" | "surface" | "button" | "ring";
type PreviewCase = { group: string; label: string; kind: Kind; before: string; after: string; historicalLegacy?: boolean; afterScope?: Partial<Record<string, string>> };
type ScopeId = "legacy" | "v1" | "kanagawa";

const cases = preview.cases as PreviewCase[];
const groups = [...new Set(cases.map((item) => item.group))];
const scopes: [ScopeId, string][] = [["legacy", "Legacy (current default)"], ["v1", "Previous v1"], ["kanagawa", "Kanagawa Hybrid"]];
const colourTokens = Object.values(semanticTokens.color);

const shape: Record<Kind, string> = {
  text: "text-sm",
  chip: "inline-flex h-5 items-center rounded-badge border px-2 text-xs font-medium",
  alert: "rounded-lg border px-3 py-2 text-sm font-medium",
  surface: "rounded-lg border px-3 py-2 text-sm",
  button: "inline-flex h-8 items-center rounded-lg border border-transparent px-3 text-sm font-medium",
  ring: "inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-sm text-foreground",
};

/** The UI Kit is itself scoped, so the legacy column re-applies the unscoped :root values it reads at runtime. */
function useLegacyVariables(): CSSProperties {
  const [vars, setVars] = useState<Record<string, string>>({});
  useEffect(() => {
    const computed = getComputedStyle(document.documentElement);
    const next: Record<string, string> = {};
    for (const name of colourTokens) {
      const value = computed.getPropertyValue(name).trim();
      if (value) next[name] = value;
    }
    setVars(next);
  }, []);
  return vars as CSSProperties;
}

function Sample({ item, side, scope }: { item: PreviewCase; side: "before" | "after"; scope: ScopeId }) {
  const historical = side === "after" && scope === "legacy" && item.historicalLegacy ? (preview.historical.legacy as CSSProperties) : undefined;
  return (
    <span className={cn(shape[item.kind], side === "after" ? (item.afterScope?.[scope] ?? item.after) : item.before)} style={historical}>
      {item.kind === "ring" ? "Focused field" : item.label}
    </span>
  );
}

function ScopeColumn({ id, label }: { id: ScopeId; label: string }) {
  const legacyVars = useLegacyVariables();
  const body = (
    <div className="space-y-4 rounded-lg border border-border bg-background p-4 text-foreground" style={id === "legacy" ? legacyVars : undefined}>
      <div className="rounded-lg bg-card p-3">
        {groups.map((group) => (
          <section key={group} aria-label={`${label} ${group}`} className="space-y-2 py-2">
            <h4 className="text-xs font-medium text-muted-foreground">{group}</h4>
            {cases
              .filter((item) => item.group === group)
              .map((item) => (
                <div key={item.label} className="grid grid-cols-2 items-center gap-2">
                  <Sample item={item} side="before" scope={id} />
                  <Sample item={item} side="after" scope={id} />
                </div>
              ))}
          </section>
        ))}
      </div>
    </div>
  );
  return id === "legacy" ? body : <DesignScope revision={id as DesignRevision}>{body}</DesignScope>;
}

/** Colour contract preview: reference only. Values come from the production tokens of each scope. */
export function ColorProposalSamples() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Semantic colour contract (Package C-01)</CardTitle>
        <CardDescription>Left: what modules used before. Right: production semantic tokens (soft-status text, destructive foreground, legacy primary). Hover states are static colours, not interaction proof; the real components are in Controls, Data display and Feedback. The indigo rows are approved local exceptions.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 xl:grid-cols-3">
        {scopes.map(([id, label]) => (
          <div key={id} className="space-y-2">
            <h3 className="text-sm font-semibold">{label}</h3>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground"><span>Before</span><span>After</span></div>
            <ScopeColumn id={id} label={label} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
