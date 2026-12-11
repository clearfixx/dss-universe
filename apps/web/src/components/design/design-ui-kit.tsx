"use client";

import { useState, type ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DesignScope, type DesignRevision } from "@/components/ui/design-scope";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

import { AvatarGroupSamples } from "./avatar-group-samples";
import { ComponentCatalog } from "./component-catalog";
import { ColorProposalSamples } from "./color-proposal-samples";
import { FieldBorderSamples } from "./field-border-samples";
import { FoundationSamples } from "./foundation-samples";
import { ControlSamples } from "./control-samples";
import { DataSamples, FeedbackSamples } from "./data-samples";
import { NavigationSamples, OverlaySamples } from "./interaction-samples";

const sections = [
  ["foundations", "Foundations"],
  ["controls", "Controls"],
  ["data", "Data display"],
  ["overlays", "Overlays"],
  ["navigation", "Navigation"],
  ["feedback", "Feedback"],
  ["patterns", "Patterns"],
  ["catalog", "Component catalog"],
  ["colour", "Colour proposal"],
] as const;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`kit-${id}-title`} className="scroll-mt-24 space-y-4">
      <h2 id={`kit-${id}-title`} className="font-heading text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function DesignUiKit() {
  const [revision, setRevision] = useState(0);
  const [theme, setTheme] = useState<DesignRevision>("kanagawa");

  return (
    <DesignScope revision={theme}>
      <div className="mx-auto max-w-[1500px] space-y-8 p-4 sm:p-6">
        <header className="space-y-2">
          <p className="text-xs font-medium text-link">DSS Universe / Palette Lab</p>
          <h1 className="font-heading text-[length:var(--dss-text-h1)] font-semibold leading-tight">DSS UI Kit</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Internal component reference. All values are examples; interactions stay in this preview and never write platform data.</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Preview palette</span>
              <Select value={theme} onValueChange={(value) => setTheme(value === "v1" ? "v1" : "kanagawa")}>
                <SelectTrigger aria-label="Preview palette"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kanagawa">Kanagawa Hybrid · Balanced</SelectItem>
                  <SelectItem value="v1">Previous v1</SelectItem>
                </SelectContent>
              </Select>
            </div>
          <button type="button" onClick={() => setRevision((value) => value + 1)} className="text-sm text-link underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">Reset preview</button>
          </div>
        </header>
        <nav aria-label="UI Kit sections" className="flex flex-wrap gap-x-4 gap-y-2 border-b border-border pb-4 text-sm">
          {sections.map(([id, label]) => <a key={id} href={`#${id}`} className="text-link hover:underline focus-visible:outline-2 focus-visible:outline-ring">{label}</a>)}
        </nav>
        <div key={revision} className="space-y-10">
          <Section id="foundations" title="Foundations"><FoundationSamples /></Section>
          <Section id="controls" title="Controls"><ControlSamples /></Section>
          <Section id="data" title="Data display"><div className="space-y-6"><DataSamples /><AvatarGroupSamples /></div></Section>
          <Section id="overlays" title="Overlays"><OverlaySamples /></Section>
          <Section id="navigation" title="Navigation"><NavigationSamples /></Section>
          <Section id="feedback" title="Feedback"><FeedbackSamples /></Section>
          <Section id="patterns" title="Patterns">
            <Card>
              <CardHeader><CardTitle>Composition pattern</CardTitle><CardDescription>Combine semantic surfaces, real controls and explicit feedback. Keep module permissions and data ownership outside the UI primitive.</CardDescription></CardHeader>
              <CardContent><Separator /><p className="mt-4 text-sm text-muted-foreground">Use the examples above as implementation references, not as templates for domain logic.</p></CardContent>
            </Card>
          </Section>
          <Section id="catalog" title="Component catalog"><ComponentCatalog /></Section>
          <Section id="colour" title="Colour proposal"><div className="space-y-6"><ColorProposalSamples /><FieldBorderSamples /></div></Section>
        </div>
      </div>
    </DesignScope>
  );
}
