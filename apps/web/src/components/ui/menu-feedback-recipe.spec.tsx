import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "./dropdown-menu";
import { Alert, AlertDescription, AlertTitle, EmptyState, EmptyStateDescription, EmptyStateTitle, ErrorState, LoadingState, Skeleton, Spinner } from "./feedback";
import { Progress } from "./progress";
import { Toast } from "./toast";

/**
 * Package B, menu and feedback: extraction only. These are the class strings
 * every dropdown menu part, feedback component, Progress and Toast rendered
 * before the shared recipes existed. Change one on purpose by updating the
 * recipe and this table together, in a reviewed design change.
 */
const MENU: Record<string, string> = {
  "dropdown-menu-content": "rounded-menu bg-popover text-popover-foreground shadow-md ring-1 ring-overlay-outline z-(--dss-layer-overlay) max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) min-w-32 origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto p-1 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:overflow-hidden data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
  "dropdown-menu-sub-content": "rounded-menu bg-popover text-popover-foreground shadow-md ring-1 ring-overlay-outline z-(--dss-layer-overlay) min-w-[96px] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden p-1 shadow-lg duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
  "dropdown-menu-item": "group/dropdown-menu-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground not-data-[variant=destructive]:focus:**:text-menu-active-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive-soft data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive-soft dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive-soft",
  "dropdown-menu-checkbox-item": "relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground focus:**:text-menu-active-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  "dropdown-menu-label": "px-1.5 py-1 text-xs font-medium text-muted-foreground data-inset:pl-7",
  "dropdown-menu-separator": "-mx-1 my-1 h-px bg-border",
  "dropdown-menu-shortcut": "ml-auto text-xs tracking-widest text-muted-foreground group-focus/dropdown-menu-item:text-menu-active-foreground",
  "dropdown-menu-sub-trigger": "flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground not-data-[variant=destructive]:focus:**:text-menu-active-foreground data-inset:pl-7 data-open:bg-menu-active data-open:text-menu-active-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  "dropdown-menu-checkbox-item-indicator": "pointer-events-none absolute right-2 flex items-center justify-center"
};

const FEEDBACK: Record<string, string> = {
  "alert-title": "font-medium",
  "alert-description": "mt-1 text-muted-foreground",
  "empty-state": "flex flex-col items-center gap-3 rounded-card border border-dashed border-border p-6 text-center",
  "empty-state-title": "font-heading text-base font-medium text-foreground",
  "empty-state-description": "max-w-md text-sm text-muted-foreground",
  "skeleton": "rounded-md bg-muted motion-safe:animate-pulse",
  "loading-state": "space-y-3",
  "spinner": "size-4 shrink-0 motion-safe:animate-spin",
  "error-state": "flex flex-col items-start gap-3 rounded-card border border-border bg-card p-4 text-sm",
  "progress": "block h-2 w-full overflow-hidden rounded-full bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
};

const ALERT: Record<string, string> = {
  "default": "border-border bg-card text-foreground",
  "info": "border-brand-cyan/30 bg-brand-cyan/5 text-foreground",
  "success": "border-success/30 bg-success/5 text-foreground",
  "warning": "border-warning/30 bg-warning/5 text-foreground",
  "destructive": "border-destructive/30 bg-destructive/5 text-foreground"
};

const TOAST = {
  "root": "flex items-start gap-3 rounded-card bg-popover p-3 text-sm text-popover-foreground ring-1 ring-overlay-outline",
  "dismiss": "shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
};

const set = (value: string | null | undefined) => [...new Set((value ?? "").split(/\s+/).filter(Boolean))].sort();
const classOf = (root: ParentNode, slot: string) => root.querySelector(`[data-slot="${slot}"]`)?.getAttribute("class");

describe("menu recipe parity", () => {
  it("renders every dropdown menu part with the frozen class set", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>t</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>l</DropdownMenuLabel>
          <DropdownMenuItem>i<DropdownMenuShortcut>s</DropdownMenuShortcut></DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked>c</DropdownMenuCheckboxItem>
          <DropdownMenuRadioGroup value="r"><DropdownMenuRadioItem value="r">r</DropdownMenuRadioItem></DropdownMenuRadioGroup>
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>st</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>x</DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    for (const slot of Object.keys(MENU)) {
      expect(set(classOf(document.body, slot)), slot).toEqual(set(cn(MENU[slot])));
    }
    expect(set(classOf(document.body, "dropdown-menu-radio-item")), "radio").toEqual(set(MENU["dropdown-menu-checkbox-item"]));
  });
});

describe("feedback recipe parity", () => {
  it.each(Object.keys(ALERT))("Alert %s renders the frozen class set", (variant) => {
    const { container } = render(<Alert variant={variant as "default"}>x</Alert>);
    expect(set(classOf(container, "alert"))).toEqual(set(cn("rounded-card border p-4 text-sm", ALERT[variant])));
  });

  it("renders every feedback part and Progress with the frozen class set", () => {
    const { container } = render(
      <div>
        <Alert><AlertTitle>t</AlertTitle><AlertDescription>d</AlertDescription></Alert>
        <EmptyState><EmptyStateTitle>t</EmptyStateTitle><EmptyStateDescription>d</EmptyStateDescription></EmptyState>
        <LoadingState aria-label="l"><Skeleton /></LoadingState>
        <Spinner />
        <ErrorState>e</ErrorState>
        <Progress value={10} />
      </div>,
    );
    for (const slot of Object.keys(FEEDBACK)) {
      const rendered = set(classOf(container, slot)).filter((name) => !name.startsWith("lucide"));
      expect(rendered, slot).toEqual(set(FEEDBACK[slot]));
    }
  });

  it.each([
    ["default", ""],
    ["success", "text-success-soft"],
    ["warning", "text-warning-soft"],
    ["destructive", "text-destructive-soft"],
  ] as const)("renders Toast %s with the frozen class sets", (tone, toneClass) => {
    const { container } = render(<Toast tone={tone} onDismiss={() => undefined} dismissLabel="x">m</Toast>);
    expect(set(classOf(container, "toast"))).toEqual(set(TOAST.root));
    expect(set(container.querySelector("[role]")?.getAttribute("class"))).toEqual(set(cn("min-w-0 flex-1", toneClass)));
    expect(set(container.querySelector("button")?.getAttribute("class"))).toEqual(set(TOAST.dismiss));
  });
});
