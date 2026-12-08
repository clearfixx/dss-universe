"use client";

/**
 * Workspace Smoke Prototype: a small technical screen that exercises the
 * Design Studio (isolation, viewports, scopes, overlays). It composes shared
 * UI components only; data is local and nothing is persisted.
 */
import { useMemo, useState } from "react";

import { AvatarGroup } from "@/components/ui/avatar-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState, EmptyStateDescription, EmptyStateTitle, ErrorState, LoadingState, Skeleton } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import type { PrototypeProps } from "../types";
import { longItem, smokeItems, smokeMembers, type SmokeItem } from "./fixtures";

const STATUS_VARIANT = { ready: "success", review: "warning", blocked: "destructive" } as const;

function ItemRow({ item }: { item: SmokeItem }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg bg-muted p-3 sm:flex-row sm:items-center sm:justify-between" data-testid="smoke-item">
      <div className="min-w-0">
        <p className="font-medium wrap-anywhere">{item.title}</p>
        <p className="text-sm text-muted-foreground wrap-anywhere">{item.summary}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <time className="text-xs text-muted-foreground" dateTime={item.date}>{item.date}</time>
        <Badge variant={STATUS_VARIANT[item.status]}>{item.status}</Badge>
      </div>
    </li>
  );
}

function Items({ scenario, query, sort }: { scenario: string; query: string; sort: string }) {
  const items = useMemo(() => {
    const base = scenario === "empty" ? [] : scenario === "long-content" ? [longItem, ...smokeItems.slice(0, 2)] : smokeItems;
    const filtered = base.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()));
    return sort === "title" ? [...filtered].sort((a, b) => a.title.localeCompare(b.title)) : filtered;
  }, [scenario, query, sort]);

  if (scenario === "loading") {
    return (
      <LoadingState aria-label="Loading items" className="space-y-2">
        {[0, 1, 2].map((key) => <Skeleton key={key} className="h-14 w-full" />)}
      </LoadingState>
    );
  }
  if (scenario === "error") {
    return (
      <ErrorState role="alert">
        <p className="font-medium">Items could not be loaded</p>
        <p className="text-sm text-muted-foreground">This is a demonstration error; nothing was requested.</p>
      </ErrorState>
    );
  }
  if (items.length === 0) {
    return (
      <EmptyState>
        <EmptyStateTitle>{query ? "Nothing matches" : "No items yet"}</EmptyStateTitle>
        <EmptyStateDescription>{query ? "Try a different search." : "Items will appear here."}</EmptyStateDescription>
      </EmptyState>
    );
  }
  return <ul className="space-y-2">{items.map((item) => <ItemRow key={item.id} item={item} />)}</ul>;
}

export default function WorkspaceSmokePrototype({ scenario }: PrototypeProps) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("date");
  const [tab, setTab] = useState("items");
  const [log, setLog] = useState("No action yet");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6" data-scenario={scenario}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">Workspace smoke</h1>
          <p className="text-sm text-muted-foreground">Technical screen for the Design Studio. Local data only.</p>
        </div>
        <div className="flex items-center gap-3">
          <AvatarGroup surface="canvas" members={[...smokeMembers]} label="Demo members" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="outline">Actions</Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Demo actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setLog("Menu: Duplicate selected")}>Duplicate</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setLog("Menu: Archive selected")}>Archive</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
            <CardDescription>Search, sort and switch tabs; state stays local.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input aria-label="Search items" placeholder="Search items" value={query} onChange={(event) => setQuery(event.target.value)} />
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger aria-label="Sort items" className="sm:w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Newest first</SelectItem>
                  <SelectItem value="title">By title</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="items">Items</TabsTrigger>
                <TabsTrigger value="notes">Notes</TabsTrigger>
              </TabsList>
              <TabsContent value="items" className="pt-3"><Items scenario={scenario} query={query} sort={sort} /></TabsContent>
              <TabsContent value="notes" className="pt-3 text-sm text-muted-foreground">Notes are a demonstration tab without data.</TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Overlays</CardTitle>
            <CardDescription>Rendered inside this document.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Dialog>
              <DialogTrigger asChild><Button type="button">Open dialog</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Demo dialog</DialogTitle>
                  <DialogDescription>Check focus, backdrop and the shared surface. Nothing is saved.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline" onClick={() => setLog("Dialog closed")}>Close</Button></DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Popover>
              <PopoverTrigger asChild><Button type="button" variant="outline">Open popover</Button></PopoverTrigger>
              <PopoverContent aria-label="Demo popover">
                <p className="mb-3">Contextual information.</p>
                <PopoverClose asChild><Button type="button" variant="outline">Close popover</Button></PopoverClose>
              </PopoverContent>
            </Popover>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild><Button type="button" variant="ghost">Tooltip</Button></TooltipTrigger>
                <TooltipContent>Additional context</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="smoke-log">{log}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
