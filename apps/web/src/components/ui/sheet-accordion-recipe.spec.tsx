import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { accordionSlots, backdropVariants, sheetSlots, surfaceVariants } from "@dss/design-system";

import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "./alert-dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "./sheet";

/**
 * Package B-Final: extraction only. Frozen class strings of the Sheet, Accordion,
 * Select item and the three backdrops as they rendered before the shared recipes
 * existed. Change one on purpose by updating the recipe and this table together.
 */
const LEGACY: Record<string, string> = {
  "sheet-overlay": "fixed inset-0 z-(--dss-layer-overlay) bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
  "sheet-content": "fixed z-(--dss-layer-overlay) flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-[side=bottom]:data-open:slide-in-from-bottom-10 data-[side=left]:data-open:slide-in-from-left-10 data-[side=right]:data-open:slide-in-from-right-10 data-[side=top]:data-open:slide-in-from-top-10 data-closed:animate-out data-closed:fade-out-0 data-[side=bottom]:data-closed:slide-out-to-bottom-10 data-[side=left]:data-closed:slide-out-to-left-10 data-[side=right]:data-closed:slide-out-to-right-10 data-[side=top]:data-closed:slide-out-to-top-10",
  "sheet-header": "flex flex-col gap-0.5 p-4",
  "sheet-footer": "mt-auto flex flex-col gap-2 p-4",
  "sheet-title": "font-heading text-base leading-snug font-medium text-foreground",
  "sheet-description": "text-sm text-muted-foreground",
  "sheet-close-button": "absolute top-3 right-3",
  "accordion-item": "border-b border-border last:border-b-0",
  "accordion-trigger": "flex w-full items-center justify-between gap-3 rounded-md py-3 text-left text-sm font-medium hover:text-link focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 [&[data-state=open]>svg]:rotate-180",
  "accordion-content": "pb-3 text-sm text-muted-foreground",
  "accordion-indicator": "size-4 shrink-0 text-muted-foreground transition-transform",
  "select-item": "relative flex min-h-9 cursor-default items-center gap-2 rounded-md py-2 pr-9 pl-3 text-sm outline-none select-none data-highlighted:bg-menu-active data-highlighted:text-menu-active-foreground data-disabled:opacity-50",
  "select-item-indicator": "absolute right-3",
  "dialog-overlay": "fixed inset-0 isolate z-(--dss-layer-overlay) bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
  "alert-dialog-overlay": "fixed inset-0 z-(--dss-layer-overlay) bg-black/10 supports-backdrop-filter:backdrop-blur-xs"
};

const set = (value: string | null | undefined) => [...new Set((value ?? "").split(/\s+/).filter(Boolean))].sort();
const q = (slot: string) => document.body.querySelector(`[data-slot="${slot}"]`)?.getAttribute("class");

describe("sheet, accordion, select item and backdrop parity", () => {
  it("renders the Sheet parts with the frozen class sets", () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetHeader><SheetTitle>t</SheetTitle><SheetDescription>d</SheetDescription></SheetHeader>
          <SheetFooter>f</SheetFooter>
        </SheetContent>
      </Sheet>,
    );
    for (const slot of ["sheet-overlay", "sheet-content", "sheet-header", "sheet-footer", "sheet-title", "sheet-description"]) {
      expect(set(q(slot)), slot).toEqual(set(LEGACY[slot]));
    }
    expect(set(document.body.querySelector('[data-slot="sheet-content"] button')?.getAttribute("class"))).toContain("absolute");
    expect(document.body.querySelector('[data-slot="sheet-content"]')?.getAttribute("data-side")).toBe("right");
  });

  it("keeps all four Sheet sides in one class string", () => {
    for (const side of ["top", "right", "bottom", "left"]) expect(sheetSlots.content).toContain(`data-[side=${side}]:`);
  });

  it("renders the Accordion parts with the frozen class sets", () => {
    const { container } = render(
      <Accordion type="single" collapsible defaultValue="a">
        <AccordionItem value="a"><AccordionTrigger>t</AccordionTrigger><AccordionContent>c</AccordionContent></AccordionItem>
      </Accordion>,
    );
    expect(set(container.querySelector('[data-slot="accordion-item"]')?.getAttribute("class"))).toEqual(set(LEGACY["accordion-item"]));
    expect(set(container.querySelector('[data-slot="accordion-trigger"]')?.getAttribute("class"))).toEqual(set(LEGACY["accordion-trigger"]));
    expect(set(container.querySelector('[data-slot="accordion-content"]')?.getAttribute("class"))).toEqual(set(LEGACY["accordion-content"]));
    expect(set(container.querySelector('[data-slot="accordion-trigger"] svg')?.getAttribute("class")).filter((name) => !name.startsWith("lucide"))).toEqual(set(LEGACY["accordion-indicator"]));
    expect(set(accordionSlots.indicator)).toEqual(set(LEGACY["accordion-indicator"]));
  });

  it("renders the Select item with the frozen class set", () => {
    class Observer { observe() {} unobserve() {} disconnect() {} }
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= Observer;
    (Element.prototype as { hasPointerCapture?: unknown }).hasPointerCapture ??= () => false;
    (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView ??= () => undefined;
    render(
      <Select open defaultValue="a">
        <SelectTrigger />
        <SelectContent><SelectItem value="a">A</SelectItem></SelectContent>
      </Select>,
    );
    expect(set(q("select-item"))).toEqual(set(LEGACY["select-item"]));
  });

  it("renders the Dialog, AlertDialog and Sheet backdrops with the frozen class sets", () => {
    render(<Dialog open><DialogContent><DialogTitle>t</DialogTitle><DialogDescription>d</DialogDescription></DialogContent></Dialog>);
    expect(set(q("dialog-overlay"))).toEqual(set(LEGACY["dialog-overlay"]));
    render(<AlertDialog open><AlertDialogContent><AlertDialogTitle>t</AlertDialogTitle><AlertDialogDescription>d</AlertDialogDescription></AlertDialogContent></AlertDialog>);
    expect(set(q("alert-dialog-overlay"))).toEqual(set(LEGACY["alert-dialog-overlay"]));
  });

  it("exposes the sheet surface level and the backdrop motion variants", () => {
    expect(set(surfaceVariants({ level: "sheet" }))).toEqual(set("bg-popover bg-clip-padding text-popover-foreground shadow-lg"));
    expect(set(backdropVariants())).toEqual(set(LEGACY["alert-dialog-overlay"]));
    expect(set(backdropVariants({ motion: "fade" }))).toEqual(set(LEGACY["sheet-overlay"]));
  });
});
