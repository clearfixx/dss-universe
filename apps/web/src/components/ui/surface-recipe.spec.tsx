import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { cardSlots, cardVariants, surfaceVariants } from "@dss/design-system";

import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "./alert-dialog";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

/**
 * Package B, surfaces: extraction only. These are the frozen class sets every
 * Card slot and floating/modal surface rendered before the shared recipes
 * existed (captured from the running components). Change a surface on purpose
 * by updating the recipe and this table together, in a reviewed design change.
 */
const LEGACY: Record<string, string> = {
  "card:default":
    "*:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card [--card-spacing:--spacing(4)] bg-card data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 flex flex-col gap-(--card-spacing) group/card has-[>img:first-child]:pt-0 has-data-[slot=card-footer]:pb-0 overflow-hidden py-(--card-spacing) ring-1 ring-card-outline rounded-card text-card-foreground text-sm",
  "card-header":
    "@container/card-header [.border-b]:pb-(--card-spacing) auto-rows-min gap-1 grid group/card-header has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] items-start px-(--card-spacing) rounded-t-card",
  "card-title":
    "font-heading font-medium group-data-[size=sm]/card:text-sm leading-snug text-base",
  "card-description":
    "text-muted-foreground text-sm",
  "card-action":
    "col-start-2 justify-self-end row-span-2 row-start-1 self-start",
  "card-content":
    "px-(--card-spacing)",
  "card-footer":
    "bg-card-footer border-t flex items-center p-(--card-spacing) rounded-b-card",
  "card:sm":
    "*:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card [--card-spacing:--spacing(4)] bg-card data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 flex flex-col gap-(--card-spacing) group/card has-[>img:first-child]:pt-0 has-data-[slot=card-footer]:pb-0 overflow-hidden py-(--card-spacing) ring-1 ring-card-outline rounded-card text-card-foreground text-sm",
  "popover-content":
    "bg-popover max-w-[calc(100vw-2rem)] outline-none p-4 ring-1 ring-overlay-outline rounded-menu shadow-md text-popover-foreground text-sm w-72 z-(--dss-layer-overlay)",
  "tooltip-content":
    "bg-popover max-w-64 px-3 py-2 ring-1 ring-overlay-outline rounded-menu shadow-md text-popover-foreground text-xs z-(--dss-layer-overlay)",
  "dropdown-menu-content":
    "bg-popover data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:overflow-hidden data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 duration-100 max-h-(--radix-dropdown-menu-content-available-height) min-w-32 origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto p-1 ring-1 ring-overlay-outline rounded-menu shadow-md text-popover-foreground w-(--radix-dropdown-menu-trigger-width) z-(--dss-layer-overlay)",
  "dropdown-menu-sub-content":
    "bg-popover data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 duration-100 min-w-[96px] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden p-1 ring-1 ring-overlay-outline rounded-menu shadow-lg text-popover-foreground z-(--dss-layer-overlay)",
  "select-content":
    "bg-popover max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden ring-1 ring-overlay-outline rounded-menu shadow-md text-popover-foreground z-(--dss-layer-overlay)",
  "dialog-content":
    "-translate-x-1/2 -translate-y-1/2 bg-popover data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 duration-100 fixed gap-4 grid left-1/2 max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] outline-none overflow-y-auto p-4 ring-1 ring-overlay-outline rounded-card sm:max-w-sm text-popover-foreground text-sm top-1/2 w-full z-(--dss-layer-overlay)",
  "alert-dialog-content":
    "-translate-x-1/2 -translate-y-1/2 bg-popover fixed gap-4 grid left-1/2 max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] outline-none overflow-y-auto p-4 ring-1 ring-overlay-outline rounded-card sm:max-w-sm text-popover-foreground text-sm top-1/2 w-full z-(--dss-layer-overlay)",
};

const set = (value: string) => [...new Set(value.split(/\s+/).filter(Boolean))].sort();

describe("surface and card recipes", () => {
  it("renders the frozen classes in every consumer", async () => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};

    render(
      <TooltipProvider>
        <Card>
          <CardHeader>
            <CardTitle>t</CardTitle>
            <CardDescription>d</CardDescription>
            <CardAction>a</CardAction>
          </CardHeader>
          <CardContent>c</CardContent>
          <CardFooter>f</CardFooter>
        </Card>
        <Card size="sm">
          <CardContent>c</CardContent>
        </Card>
        <Popover open>
          <PopoverTrigger>p</PopoverTrigger>
          <PopoverContent>x</PopoverContent>
        </Popover>
        <Tooltip open>
          <TooltipTrigger>t</TooltipTrigger>
          <TooltipContent>tip</TooltipContent>
        </Tooltip>
        <DropdownMenu open>
          <DropdownMenuTrigger>m</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger>s</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>sc</DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
        <Select open>
          <SelectTrigger />
          <SelectContent>
            <SelectItem value="a">a</SelectItem>
          </SelectContent>
        </Select>
        <Dialog open>
          <DialogContent>
            <DialogTitle>t</DialogTitle>
            <DialogDescription>d</DialogDescription>
          </DialogContent>
        </Dialog>
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogTitle>t</AlertDialogTitle>
            <AlertDialogDescription>d</AlertDialogDescription>
          </AlertDialogContent>
        </AlertDialog>
      </TooltipProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 200));

    const found: Record<string, string> = {};
    for (const element of document.body.querySelectorAll("[data-slot]")) {
      const slot = element.getAttribute("data-slot") ?? "";
      const key = slot === "card" ? `card:${element.getAttribute("data-size")}` : slot;
      if (key in LEGACY) found[key] = element.getAttribute("class") ?? "";
    }
    expect(Object.keys(found).sort()).toEqual(Object.keys(LEGACY).sort());
    for (const key of Object.keys(LEGACY)) expect(set(found[key]), key).toEqual(set(LEGACY[key]));
  });

  it("builds each surface level from semantic tokens only", () => {
    expect(set(surfaceVariants({ level: "card" }))).toEqual(
      set("rounded-card bg-card text-card-foreground ring-1 ring-card-outline"),
    );
    expect(set(surfaceVariants({ level: "floating" }))).toEqual(
      set("rounded-menu bg-popover text-popover-foreground shadow-md ring-1 ring-overlay-outline"),
    );
    expect(set(surfaceVariants({ level: "modal" }))).toEqual(
      set("rounded-card bg-popover text-popover-foreground ring-1 ring-overlay-outline"),
    );
  });

  it("composes the card root from the card surface and keeps one slot per card part", () => {
    for (const name of set(surfaceVariants({ level: "card" }))) expect(set(cardVariants())).toContain(name);
    expect(Object.keys(cardSlots).sort()).toEqual(["action", "content", "description", "footer", "header", "title"]);
  });
});
