"use client";

import { useState, type ReactNode } from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";

import { typographyVariants } from "@dss/design-system";

import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Checkbox, Label } from "@/components/ui/choice-fields";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Alert, AlertDescription, AlertTitle, Loader } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { RadioGroup } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { CATALOG } from "./component-catalog-data";

const SURFACES = [
  ["canvas", "Page", "bg-background"],
  ["card", "Card", "bg-card"],
  ["overlay", "Popover", "bg-popover"],
] as const;

function Demo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </div>
  );
}

export function ComponentCatalog() {
  const [surface, setSurface] = useState<(typeof SURFACES)[number][0]>("card");
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [checked, setChecked] = useState<[boolean, boolean]>([true, false]);
  const [action, setAction] = useState("");
  const all = checked.every(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Surface</span>
        <Select value={surface} onValueChange={(value) => setSurface(value as typeof surface)}>
          <SelectTrigger aria-label="Demo surface"><SelectValue /></SelectTrigger>
          <SelectContent>{SURFACES.map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div data-testid="catalog-stage" data-surface={surface} className={cn("grid gap-8 rounded-card border border-border p-4 sm:p-6 lg:grid-cols-2", SURFACES.find(([id]) => id === surface)![2])}>
        <Demo title="Button states and IconButton">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" loading={saving} onClick={() => setSaving(true)}>Save draft</Button>
            <Button type="button" variant="secondary" onClick={() => setSaving(false)}>Stop saving</Button>
            <Button type="button" variant="secondary" disabled>Secondary disabled</Button>
            <IconButton aria-label="Edit demo"><Pencil aria-hidden="true" /></IconButton>
            <IconButton aria-label="Copy demo" variant="outline" size="icon-sm"><Copy aria-hidden="true" /></IconButton>
            <IconButton aria-label="Delete demo" variant="destructive" loading={saving}><Trash2 aria-hidden="true" /></IconButton>
          </div>
        </Demo>

        <Demo title="Field with hint and error">
          <Field label="Station name" hint="3 characters or more." error={name && name.length < 3 ? "The name is too short." : undefined}>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Type a name" />
          </Field>
          <Field label="Read-only key">
            <Input readOnly value="DSS-2026" />
          </Field>
        </Demo>

        <Demo title="RadioGroup and indeterminate Checkbox">
          <RadioGroup legend="Delivery" name="catalog-delivery" defaultValue="daily" options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "never", label: "Never", disabled: true }]} />
          <Label className="flex items-center gap-2"><Checkbox checked={all} indeterminate={!all && checked.some(Boolean)} onChange={() => setChecked(all ? [false, false] : [true, true])} /> All channels</Label>
          <div className="space-y-2 pl-6">
            {["Mail", "Push"].map((channel, index) => (
              <Label key={channel} className="flex items-center gap-2"><Checkbox checked={checked[index]} onChange={() => setChecked((previous) => previous.map((value, i) => (i === index ? !value : value)) as [boolean, boolean])} /> {channel}</Label>
            ))}
          </div>
        </Demo>

        <Demo title="Typography roles">
          <div>
            <p className={typographyVariants({ role: "sectionTitle" })}>Section title</p>
            <p className={typographyVariants({ role: "body" })}>Body text for content.</p>
            <p className={typographyVariants({ role: "secondary" })}>Secondary description.</p>
            <p className={typographyVariants({ role: "metadata" })}>12 replies · 2 days ago</p>
            <p className={typographyVariants({ role: "numeric" })}>1 248</p>
          </div>
        </Demo>

        <Demo title="Breadcrumbs and ContextMenu">
          <Breadcrumbs label="Catalog example path" items={[{ label: "Command Deck", href: "/command-deck" }, { label: "Design", href: "/command-deck/design/ui-kit" }, { label: "Catalog" }]} />
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <button type="button" className="w-full rounded-card border border-dashed border-border p-4 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">Right-click or press Shift+F10</button>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuLabel>Example row</ContextMenuLabel>
              <ContextMenuItem onSelect={() => setAction("Renamed")}>Rename</ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={() => setAction("Removed")}>Remove</ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
          <p role="status" className="text-xs text-muted-foreground">{action ? `${action} (local demo)` : "No action yet"}</p>
        </Demo>

        <Demo title="Empty table, Loader and Alert with icon">
          <Table>
            <TableHeader><TableRow><TableHead>Service</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody><TableEmpty colSpan={2}>No services yet.</TableEmpty></TableBody>
          </Table>
          <Loader label="Loading example data" />
          <Alert variant="warning" icon><AlertTitle>Storage is almost full</AlertTitle><AlertDescription>Remove old files to continue.</AlertDescription></Alert>
        </Demo>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium">Component reference</h3>
        <ul className="grid gap-3 lg:grid-cols-2">
          {CATALOG.map((entry) => (
            <li key={entry.name} data-testid="catalog-entry" className="space-y-1 rounded-card border border-border p-3 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium">{entry.name}<Badge variant="outline">{entry.group}</Badge></p>
              <p className="text-muted-foreground">{entry.purpose}</p>
              <code className="block text-xs wrap-anywhere">{entry.usage}</code>
              {entry.limits ? <p className="text-xs text-metadata">Limit: {entry.limits}</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
