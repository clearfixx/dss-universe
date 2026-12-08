"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/choice-fields";
import { Textarea } from "@/components/ui/textarea";

import { exportCss, exportJson, parsePaletteJson } from "./storage";
import type { Palette, PaletteValues } from "./palettes";

export type PresetActions = {
  saveAs: (name: string) => void;
  update: () => void;
  remove: () => void;
  resetPalette: () => void;
  importPalette: (name: string, values: PaletteValues) => void;
};

/** Save, duplicate, reset, import and export for the palette being edited. All data stays in this browser. */
export function PresetsPanel({ source, values, changedCount, actions }: { source: Palette; values: PaletteValues; changedCount: number; actions: PresetActions }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const draft = { name: name.trim() || `${source.name} (copy)`, values };

  const show = (output: string, note: string) => { setText(output); setMessage(note); };
  const doImport = () => {
    const result = parsePaletteJson(text);
    if (!result.ok) { setMessage(result.error); return; }
    actions.importPalette(result.name, result.values);
    setMessage(result.warnings.length ? `Imported with notes: ${result.warnings.join(" ")}` : `Imported "${result.name}".`);
  };

  return (
    <section aria-label="Presets" className="flex flex-col gap-2" data-testid="lab-presets">
      <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Presets</h3>
      <p className="text-xs text-muted-foreground">{changedCount} changed token{changedCount === 1 ? "" : "s"} vs “{source.name}”. Stored in this browser only.</p>
      <div className="flex flex-col gap-1.5"><Label htmlFor="lab-preset-name">Preset name</Label><Input id="lab-preset-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={`${source.name} (copy)`} /></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => { actions.saveAs(draft.name); setName(""); setMessage("Saved as a new preset."); }}>Save as preset</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => { actions.saveAs(`${source.name} (copy)`); setMessage("Duplicated."); }}>Duplicate</Button>
        <Button type="button" size="sm" variant="secondary" disabled={source.builtin || changedCount === 0} onClick={() => { actions.update(); setMessage("Preset updated."); }}>Update preset</Button>
        <Button type="button" size="sm" variant="outline" disabled={changedCount === 0} onClick={actions.resetPalette}>Reset palette</Button>
        <Button type="button" size="sm" variant="destructive" disabled={source.builtin} onClick={actions.remove}>Delete preset</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => show(exportJson(draft), "JSON export (all tokens).")}>Export JSON</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => show(exportCss(draft), "CSS custom properties (all tokens).")}>Export CSS</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => show(exportJson(draft, source.values), "JSON export (changed tokens only).")}>Changed only (JSON)</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => show(exportCss(draft, source.values), "CSS export (changed tokens only).")}>Changed only (CSS)</Button>
      </div>
      <Label htmlFor="lab-io">Import / export text</Label>
      <Textarea id="lab-io" value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} className="min-h-24 font-mono text-xs" placeholder='{"name":"My palette","tokens":{"background":"…"}}' />
      <div className="flex gap-2"><Button type="button" size="sm" variant="secondary" disabled={text.trim() === ""} onClick={doImport}>Import JSON</Button><Button type="button" size="sm" variant="ghost" disabled={text === ""} onClick={() => void navigator.clipboard?.writeText(text)}>Copy</Button></div>
      <p role="status" className="min-h-4 text-xs text-muted-foreground" data-testid="lab-message">{message}</p>
    </section>
  );
}
