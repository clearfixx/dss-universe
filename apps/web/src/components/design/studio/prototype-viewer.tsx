"use client";

import Link from "next/link";
import { ExternalLink, RotateCcw } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/choice-fields";
import { previewHref } from "@/features/design-prototypes/registry";
import {
  PROTOTYPE_SCOPES,
  PROTOTYPE_VIEWPORTS,
  type PrototypeMetadata,
  type PrototypeScope,
  type PrototypeViewportId,
} from "@/features/design-prototypes/types";

const SCOPE_LABEL: Record<PrototypeScope, string> = { legacy: "Legacy", v1: "v1", kanagawa: "Kanagawa" };

/**
 * Viewer: a toolbar plus a same-origin iframe. The iframe is a separate
 * document, so media queries follow its real width, Radix portals stay inside
 * it and the Studio's own scope/CSS never reach the prototype. All choices are
 * local state; nothing global (theme, cookies, storage) is touched.
 */
export function PrototypeViewer({
  metadata,
  initialScope,
  initialScenario,
  initialViewport,
}: {
  metadata: PrototypeMetadata;
  initialScope: PrototypeScope;
  initialScenario: string;
  initialViewport: PrototypeViewportId;
}) {
  const [scope, setScope] = useState(initialScope);
  const [scenario, setScenario] = useState(initialScenario);
  const [viewport, setViewport] = useState(initialViewport);
  const [generation, setGeneration] = useState(0);
  const width = PROTOTYPE_VIEWPORTS[viewport].width;
  const src = previewHref(metadata.id, scope, scenario);

  return (
    <section aria-label={`${metadata.title} viewer`} className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-lg font-semibold">{metadata.title}</h1>
        <Badge variant="outline">v{metadata.version}</Badge>
        <Badge variant="secondary">{metadata.status}</Badge>
        <Link href="/command-deck/design/prototypes" className="ml-auto text-sm text-link hover:underline">All prototypes</Link>
      </div>
      <div role="toolbar" aria-label="Preview controls" className="flex flex-wrap items-center gap-2 rounded-lg bg-card p-2">
        <NativeSelect aria-label="Design scope" value={scope} onChange={(event) => setScope(event.target.value as PrototypeScope)} className="w-32">
          {PROTOTYPE_SCOPES.map((value) => <option key={value} value={value}>{SCOPE_LABEL[value]}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Viewport" value={viewport} onChange={(event) => setViewport(event.target.value as PrototypeViewportId)} className="w-44">
          {metadata.viewports.map((id) => (
            <option key={id} value={id}>{PROTOTYPE_VIEWPORTS[id].label}{PROTOTYPE_VIEWPORTS[id].width ? ` · ${PROTOTYPE_VIEWPORTS[id].width}px` : ""}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Scenario" value={scenario} onChange={(event) => setScenario(event.target.value)} className="w-44">
          {metadata.scenarios.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </NativeSelect>
        <Button type="button" variant="outline" onClick={() => { setScenario(metadata.scenarios[0].id); setGeneration((value) => value + 1); }}>
          <RotateCcw aria-hidden="true" /> Reset
        </Button>
        <a href={src} target="_blank" rel="noopener" className="ml-auto inline-flex items-center gap-1 text-sm text-link hover:underline">
          Open standalone preview <ExternalLink aria-hidden="true" className="size-4" />
        </a>
      </div>
      <div className="overflow-x-auto rounded-lg bg-muted p-2" data-testid="viewport-area">
        <iframe
          key={`${generation}:${src}`}
          title={`${metadata.title} preview`}
          src={src}
          style={{ width: width ?? "100%" }}
          className="mx-auto block h-[70dvh] min-h-96 max-w-none rounded-lg bg-background"
          data-viewport={viewport}
        />
      </div>
    </section>
  );
}
