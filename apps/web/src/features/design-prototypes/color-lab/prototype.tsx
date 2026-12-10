"use client";

/**
 * DSS Color Lab. Palettes are applied as CSS custom properties on the preview panes only; the lab chrome uses
 * Kanagawa Violet Elevation v1.0. Portalled overlays (outside the pane) follow the pane last interacted with through one
 * stylesheet that exists only while this prototype is mounted. Nothing is persisted outside the palette store (storage.ts).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Expand, Shrink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label, NativeSelect } from "@/components/ui/choice-fields";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import type { PrototypeProps } from "../types";
import { Inspector } from "./inspector";
import { BUILTIN_PALETTES, KANAGAWA_VIOLET_ELEVATION, TOKENS, paletteStyle, type Palette, type PaletteValues } from "./palettes";
import { HubFrame } from "./hub-frame";
import { Playground, StatesMatrix } from "./playground";
import { PresetsPanel } from "./presets-panel";
import { changedIds, commitStored, newPaletteId, parseStored, readStoredText, subscribeStored } from "./storage";
import { TokenEditor } from "./token-editor";

type Slot = "left" | "right";

function subscribeWide(notify: () => void): () => void {
  const query = window.matchMedia("(min-width: 1024px)");
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

function overlayCss(values: PaletteValues): string {
  const declarations = Object.entries(paletteStyle(values)).map(([name, value]) => `${name}:${value};`).join("");
  return `body{${declarations}}body>[data-dss-design],body>[data-radix-popper-content-wrapper] [data-dss-design]{${declarations}}`;
}

function Pane({ slot, name, values, onActivate, active, children, showTitle }: { slot: Slot; name: string; values: PaletteValues; onActivate: () => void; active: boolean; children: React.ReactNode; showTitle: boolean }) {
  return (
    <div style={paletteStyle(values)} data-lab-pane={slot} data-active={active || undefined} onPointerDownCapture={onActivate} onFocusCapture={onActivate}
      className={cn("@container min-w-0 rounded-card bg-background p-3 text-foreground", active && showTitle && "ring-1 ring-ring")}>
      {showTitle && <h2 className="mb-3 text-sm font-semibold" data-testid={`pane-title-${slot}`}>{name}</h2>}
      {children}
    </div>
  );
}

export default function ColorLab({ scenario }: PrototypeProps) {
  const storedText = useSyncExternalStore(subscribeStored, readStoredText, () => "");
  const stored = useMemo(() => parseStored(storedText), [storedText]);
  const custom = stored.palettes;
  const ids: Record<Slot, string> = { left: stored.left, right: stored.right };
  const [drafts, setDrafts] = useState<Record<Slot, PaletteValues | null>>({ left: null, right: null });
  const [slot, setSlot] = useState<Slot>("left");
  const [previewOnly, setPreviewOnly] = useState(false);
  const [persisted, setPersisted] = useState(true);

  const all = useMemo(() => [...BUILTIN_PALETTES, ...custom], [custom]);
  const find = (id: string) => all.find((palette) => palette.id === id) ?? BUILTIN_PALETTES[0]!;
  const compare = scenario === "compare";
  const states = scenario === "states";
  const commit = (patch: Partial<{ palettes: Palette[]; left: string; right: string }>) => setPersisted(commitStored({ palettes: custom, left: ids.left, right: ids.right, ...patch }));

  const source = (which: Slot) => find(ids[which]);
  const valuesOf = (which: Slot): PaletteValues => drafts[which] ?? source(which).values;
  const editing = compare ? slot : "left";
  const sourceValues = source(editing).values;
  const values = valuesOf(editing);

  // Overlays outside the panes follow the pane last used.
  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-color-lab-overlay", "");
    style.textContent = overlayCss(valuesOf(editing));
    document.head.append(style);
    return () => style.remove();
  });

  const setToken = (id: string, value: string) => setDrafts((current) => ({ ...current, [editing]: { ...(current[editing] ?? source(editing).values), [id]: value } }));
  const select = (which: Slot, id: string) => { commit({ [which]: id }); setDrafts((current) => ({ ...current, [which]: null })); };
  const addPalette = (name: string, next: PaletteValues, target: Slot) => {
    const palette: Palette = { id: newPaletteId(), name, builtin: false, values: next };
    commit({ palettes: [...custom, palette].slice(-50), [target]: palette.id });
    setDrafts((current) => ({ ...current, [target]: null }));
  };
  const actions = {
    saveAs: (name: string) => addPalette(name, values, editing),
    update: () => { commit({ palettes: custom.map((palette) => (palette.id === ids[editing] ? { ...palette, values } : palette)) }); setDrafts((current) => ({ ...current, [editing]: null })); },
    remove: () => { const id = ids[editing]; commit({ palettes: custom.filter((palette) => palette.id !== id), left: ids.left === id ? "kanagawa-current" : ids.left, right: ids.right === id ? "kanagawa-current" : ids.right }); setDrafts({ left: null, right: null }); },
    resetPalette: () => setDrafts((current) => ({ ...current, [editing]: null })),
    importPalette: (name: string, next: PaletteValues) => addPalette(name, next, editing),
  };

  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 1024px)").matches, () => true);

  // Full preview hides the editor and inspector. Browser fullscreen is best-effort on top of it: if the browser refuses,
  // the preview mode still works; if the browser leaves fullscreen (Escape, F11, tab policy) the mode ends with it.
  const [fullscreenNote, setFullscreenNote] = useState("");
  const enteredFullscreen = useRef(false);
  useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement) return;
      if (enteredFullscreen.current) { enteredFullscreen.current = false; setPreviewOnly(false); }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    setFullscreenNote("");
    if (previewOnly) {
      setPreviewOnly(false);
      if (document.fullscreenElement) { enteredFullscreen.current = false; void document.exitFullscreen().catch(() => undefined); }
      return;
    }
    setPreviewOnly(true);
    const request = document.documentElement.requestFullscreen?.();
    if (!request) { setFullscreenNote("Browser fullscreen is not available here; showing the preview only."); return; }
    request.then(() => { enteredFullscreen.current = true; }).catch(() => setFullscreenNote("The browser refused fullscreen; showing the preview only."));
  };

  const changedCount = changedIds(values, sourceValues).length;
  const left = valuesOf("left");
  const right = valuesOf("right");
  const differing = TOKENS.filter((token) => left[token.id] !== right[token.id]);
  const copyToken = (id: string, from: Slot) => { const to: Slot = from === "left" ? "right" : "left"; setDrafts((current) => ({ ...current, [to]: { ...valuesOf(to), [id]: valuesOf(from)[id]! } })); };

  const preview = (
    <div className="@container flex flex-col gap-3" data-testid="lab-preview">
      {states ? (
        <Pane slot="left" name={source("left").name} values={valuesOf("left")} active onActivate={() => setSlot("left")} showTitle={false}><StatesMatrix /></Pane>
      ) : compare ? (
        // Two panes sit side by side only when the preview area can give each one a usable width; otherwise they stack
        // at full width. Either way each pane is its own container, so both render under identical conditions.
        <div className="grid gap-3 @6xl:grid-cols-2">
          {(["left", "right"] as Slot[]).map((which) => <Pane key={which} slot={which} name={source(which).name + (drafts[which] ? " (edited)" : "")} values={valuesOf(which)} active={slot === which} onActivate={() => setSlot(which)} showTitle><Playground values={valuesOf(which)} name={source(which).name} /></Pane>)}
        </div>
      ) : (
        <Pane slot="left" name={source("left").name} values={left} active onActivate={() => setSlot("left")} showTitle={false}><Playground values={left} name={source("left").name} /></Pane>
      )}
    </div>
  );

  // Full Preview: only the Community Hub, in its own document at the real width of this area, without editor or inspector.
  const fullPreview = (
    <main aria-label="Full Preview" className={cn("grid min-h-0 min-w-0 flex-1 gap-px bg-background", compare && "grid-cols-2")} data-testid="lab-full-preview">
      {(compare ? (["left", "right"] as Slot[]) : (["left"] as Slot[])).map((which) => (
        <HubFrame key={which} values={valuesOf(which)} title={`Community Hub with ${source(which).name}`} className="h-full w-full border-0" />
      ))}
    </main>
  );

  const editor = (
    <div className="flex flex-col gap-5">
      <PresetsPanel source={source(editing)} values={values} changedCount={changedCount} actions={actions} />
      <TokenEditor values={values} source={sourceValues} onChange={setToken} />
    </div>
  );
  const inspector = (
    <div className="flex flex-col gap-4">
      <Inspector values={values} title={source(editing).name} />
      {compare && (
        <section aria-label="Palette differences" className="flex flex-col gap-1.5" data-testid="lab-diff">
          <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Differences ({differing.length})</h3>
          {differing.length === 0 && <p className="text-xs text-muted-foreground">The two palettes are identical.</p>}
          {differing.map((token) => (
            <div key={token.id} className="flex items-center gap-1.5 rounded-md bg-muted/40 p-2 text-xs" data-testid={`diff-${token.id}`}>
              <span className="min-w-0 flex-1 truncate">{token.label}</span>
              <code className="shrink-0">{left[token.id]}</code>
              <Button type="button" variant="ghost" size="xs" aria-label={`Copy ${token.label} left to right`} onClick={() => copyToken(token.id, "left")}>→</Button>
              <Button type="button" variant="ghost" size="xs" aria-label={`Copy ${token.label} right to left`} onClick={() => copyToken(token.id, "right")}>←</Button>
              <code className="shrink-0">{right[token.id]}</code>
            </div>
          ))}
        </section>
      )}
    </div>
  );

  return (
    <div style={paletteStyle(KANAGAWA_VIOLET_ELEVATION)} className="flex h-dvh flex-col overflow-hidden bg-background text-foreground [color-scheme:dark] [scrollbar-color:var(--dss-scrollbar,var(--muted))_transparent] [scrollbar-width:thin]" data-testid="color-lab" data-scenario={scenario}>
      <header className="flex shrink-0 flex-wrap items-end gap-3 bg-surface-navbar px-4 py-3">
        <h1 className="mr-2 text-base font-semibold">DSS Color Lab</h1>
        <div className="flex flex-col gap-1"><Label htmlFor="lab-left">{compare ? "Palette A (left)" : "Palette"}</Label>
          <NativeSelect id="lab-left" value={ids.left} onChange={(event) => select("left", event.target.value)}>{all.map((palette) => <option key={palette.id} value={palette.id}>{palette.name}</option>)}</NativeSelect></div>
        {compare && <div className="flex flex-col gap-1"><Label htmlFor="lab-right">Palette B (right)</Label>
          <NativeSelect id="lab-right" value={ids.right} onChange={(event) => select("right", event.target.value)}>{all.map((palette) => <option key={palette.id} value={palette.id}>{palette.name}</option>)}</NativeSelect></div>}
        {compare && <div className="flex flex-col gap-1"><span className="text-sm font-medium">Editing</span>
          <div role="group" aria-label="Palette being edited" className="flex gap-1"><Button type="button" size="sm" variant={slot === "left" ? "default" : "outline"} aria-pressed={slot === "left"} onClick={() => setSlot("left")}>A</Button><Button type="button" size="sm" variant={slot === "right" ? "default" : "outline"} aria-pressed={slot === "right"} onClick={() => setSlot("right")}>B</Button></div></div>}
        <span className="flex-1" />
        {fullscreenNote && <span role="status" className="text-xs text-muted-foreground" data-testid="lab-fullscreen-note">{fullscreenNote}</span>}
        {compare && <span className="text-xs text-muted-foreground" data-testid="lab-overlay-note">Overlays (dialogs, menus, popovers) are portalled and follow the pane last used: not an exact side-by-side.</span>}
        {!persisted && <span role="status" className="text-xs text-warning-soft">Storage unavailable: changes are not saved.</span>}
        <Button type="button" variant="outline" size="sm" aria-pressed={previewOnly} onClick={toggleFullscreen}>{previewOnly ? <Shrink /> : <Expand />}{previewOnly ? "Exit preview mode" : "Full preview"}</Button>
      </header>

      {previewOnly ? fullPreview : wide ? (
      <div className="flex min-h-0 flex-1">
        <aside aria-label="Token Editor" className="w-[340px] shrink-0 overflow-y-auto bg-surface-sidebar p-4">{editor}</aside>
        <main aria-label="Live Preview" className="relative min-w-0 flex-1 overflow-y-auto p-4">{preview}</main>
        <aside aria-label="Inspector" className="w-[340px] shrink-0 overflow-y-auto bg-surface-sidebar p-4">{inspector}</aside>
      </div>
      ) : (
      <Tabs defaultValue="preview" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-4 mt-3 self-start"><TabsTrigger value="editor">Token Editor</TabsTrigger><TabsTrigger value="preview">Live Preview</TabsTrigger><TabsTrigger value="inspector">Inspector</TabsTrigger></TabsList>
        <TabsContent value="editor" className="min-h-0 overflow-y-auto p-4">{editor}</TabsContent>
        <TabsContent value="preview" className="min-h-0 overflow-y-auto p-4">{preview}</TabsContent>
        <TabsContent value="inspector" className="min-h-0 overflow-y-auto p-4">{inspector}</TabsContent>
      </Tabs>
      )}
    </div>
  );
}
