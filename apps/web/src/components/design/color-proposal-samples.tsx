import type { CSSProperties } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DesignScope, type DesignRevision } from "@/components/ui/design-scope";
import { cn } from "@/lib/utils";

import proposal from "./color-proposal.json";

type Kind = "text" | "chip" | "alert" | "surface" | "button" | "ring";
type ProposalCase = { group: string; label: string; kind: Kind; before: string; after: string; legacyOption?: "A" | "B"; afterScope?: Partial<Record<string, string>> };
type ScopeId = keyof typeof proposal.scopes;

const cases = proposal.cases as ProposalCase[];
const groups = [...new Set(cases.map((item) => item.group))];

const shape: Record<Kind, string> = {
  text: "text-sm",
  chip: "inline-flex h-5 items-center rounded-badge border px-2 text-xs font-medium",
  alert: "rounded-lg border px-3 py-2 text-sm font-medium",
  surface: "rounded-lg border px-3 py-2 text-sm",
  button: "inline-flex h-8 items-center rounded-lg border border-transparent px-3 text-sm font-medium",
  ring: "inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-sm text-foreground",
};

function Sample({ item, side, scope }: { item: ProposalCase; side: "before" | "after"; scope: ScopeId }) {
  // Legacy-only options for the primary contrast fix (v1/Kanagawa already pass and are shown unchanged).
  const option = side === "after" && scope === "legacy" && item.legacyOption ? proposal.legacyPrimaryOptions[item.legacyOption] : undefined;
  return (
    <span className={cn(shape[item.kind], side === "after" ? (item.afterScope?.[scope] ?? item.after) : item.before)} style={option as CSSProperties | undefined}>
      {item.kind === "ring" ? "Focused field" : item.label}
    </span>
  );
}

function ScopeColumn({ id }: { id: ScopeId }) {
  const scope = proposal.scopes[id];
  const style = { ...scope.vars, ...scope.proposed } as unknown as CSSProperties;
  const body = (
    <div className="space-y-4 rounded-lg border border-border bg-background p-4 text-foreground" style={style}>
      <div className="rounded-lg bg-card p-3">
        {groups.map((group) => (
          <section key={group} aria-label={`${scope.label} ${group}`} className="space-y-2 py-2">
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
  // Legacy is the unscoped default; the kit itself is scoped, so the legacy column sets its own colour variables.
  return id === "legacy" ? body : <DesignScope revision={id as DesignRevision}>{body}</DesignScope>;
}

/** Package C proposal preview. Reference only: no production module reads these values. */
export function ColorProposalSamples() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Semantic colour proposal (Package C)</CardTitle>
        <CardDescription>Left: what modules use today. Right: proposed semantic tokens, including soft-status text and a destructive foreground. Hover states are shown as static colours. Soft tokens, destructive foreground and legacy primary option B are approved for C-01; the indigo rows are approved local exceptions. Production modules are unchanged.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 xl:grid-cols-3">
        {(Object.keys(proposal.scopes) as ScopeId[]).map((id) => (
          <div key={id} className="space-y-2">
            <h3 className="text-sm font-semibold">{proposal.scopes[id].label}</h3>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground"><span>Before</span><span>After</span></div>
            <ScopeColumn id={id} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
