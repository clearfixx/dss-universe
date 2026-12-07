"use client";

import type { CSSProperties } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, NativeSelect, Radio, Switch } from "@/components/ui/choice-fields";
import { DesignScope, type DesignRevision } from "@/components/ui/design-scope";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import study from "./field-border-options.json";
import { useLegacyVariables } from "./legacy-variables";

type ScopeId = "legacy" | "v1" | "kanagawa";
const scopes: [ScopeId, string][] = [["legacy", "Legacy"], ["v1", "v1"], ["kanagawa", "Kanagawa"]];

/** Real controls on card and muted surfaces. */
function Controls({ id }: { id: string }) {
  return (
    <div className="space-y-2">
      <Input aria-label={`Search ${id}`} type="search" placeholder="Search" />
      <Input aria-label={`Text ${id}`} defaultValue="Value" />
      <Input aria-label={`Invalid ${id}`} aria-invalid="true" defaultValue="Invalid" />
      <Input aria-label={`Disabled ${id}`} disabled defaultValue="Disabled" />
      <Textarea aria-label={`Textarea ${id}`} rows={2} defaultValue="Textarea" />
      <NativeSelect aria-label={`Native select ${id}`} className="w-full" defaultValue="a"><option value="a">Native select</option></NativeSelect>
      <Select defaultValue="a"><SelectTrigger aria-label={`Select ${id}`} className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="a">Select trigger</SelectItem></SelectContent></Select>
      <div className="flex items-center gap-3">
        <Checkbox aria-label={`Checkbox ${id}`} /><Checkbox aria-label={`Checked ${id}`} defaultChecked />
        <Radio aria-label={`Radio ${id}`} name={`r-${id}`} /><Radio aria-label={`Radio checked ${id}`} name={`r-${id}`} defaultChecked />
        <Switch aria-label={`Switch ${id}`} /><Switch aria-label={`Switch on ${id}`} defaultChecked />
      </div>
    </div>
  );
}

function Option({ scope, option }: { scope: ScopeId; option: (typeof study.options)[number] }) {
  const legacy = useLegacyVariables();
  const value = (option.values as Record<string, string>)[scope];
  const style = { ...(scope === "legacy" ? legacy : {}), ...(value ? { "--input": value } : {}) } as CSSProperties;
  const body = (
    <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-background p-3 text-foreground" style={style}>
      <div className="space-y-2 rounded-lg bg-card p-3"><p className="text-xs text-muted-foreground">on card</p><Controls id={`${scope}-${option.id}-card`} /></div>
      <div className="space-y-2 rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">on muted</p><Controls id={`${scope}-${option.id}-muted`} /></div>
    </div>
  );
  return scope === "legacy" ? body : <DesignScope revision={scope as DesignRevision}>{body}</DesignScope>;
}

/** Input-border study (C-01). Reference only. Owner decision (2026-12-07): the current value is approved; A and B are rejected and kept as reference material, not proposals. */
export function FieldBorderSamples() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Field boundary study (C-01)</CardTitle>
        <CardDescription>Current — Approved; B and A — Rejected (reference only). Real controls with only the field border colour (<code>--input</code>) overridden. Measured worst-case boundary contrast of the approved value: 1.39:1 (legacy), 2.30:1 (v1), 1.04:1 (Kanagawa). This is a visual-style decision, not WCAG 2.2 AA conformance: where a field boundary is the only cue that identifies a field, treat it as an open accessibility risk and solve it with surface hierarchy or another cue during module migration.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {scopes.map(([scope, label]) => (
          <div key={scope} className="space-y-3">
            <h3 className="text-sm font-semibold">{label}</h3>
            <div className="grid gap-3 xl:grid-cols-3">
              {study.options.map((option) => (
                <div key={option.id} className="space-y-1"><p className="text-xs font-medium">{option.label}</p><Option scope={scope} option={option} /></div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
