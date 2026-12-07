import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { tableSlots, tabsSlots } from "@dss/design-system";

import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

/**
 * Package B, tabs and table: extraction only. These are the class strings
 * every part rendered before the shared recipes existed. Change one on
 * purpose by updating the recipe and this table together, in a reviewed
 * design change.
 */
const LEGACY: Record<string, string> = {
  "tabs-list": "flex w-fit max-w-full flex-wrap gap-1 rounded-menu bg-field p-1",
  "tabs-trigger":
    "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-menu-active data-[state=active]:text-menu-active-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
  "tabs-content": "mt-3 focus-visible:outline-2 focus-visible:outline-ring",
  "table-container": "w-full overflow-x-auto",
  table: "w-full caption-bottom text-sm",
  "table-header": "border-b border-border text-muted-foreground",
  "table-body": "[&>tr:last-child]:border-b-0",
  "table-footer": "border-t border-border bg-muted/30 font-medium",
  "table-row":
    "border-b border-border transition-colors hover:bg-muted/50 data-[state=selected]:bg-secondary",
  "table-head": "h-10 px-3 text-left align-middle text-xs font-medium",
  "table-cell": "px-3 py-2 align-middle",
  "table-caption": "mt-3 text-xs text-muted-foreground",
};

const set = (value: string | null | undefined) => [...new Set((value ?? "").split(/\s+/).filter(Boolean))].sort();
const classOf = (root: HTMLElement, slot: string) => root.querySelector(`[data-slot="${slot}"]`)?.getAttribute("class");

describe("tabs and table recipe parity", () => {
  it("renders every Tabs part with the frozen class set", () => {
    const { container } = render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">x</TabsContent>
      </Tabs>,
    );
    for (const slot of ["tabs-list", "tabs-trigger", "tabs-content"]) {
      expect(set(classOf(container, slot)), slot).toEqual(set(LEGACY[slot]));
    }
  });

  it("renders every Table part with the frozen class set", () => {
    const { container } = render(
      <Table>
        <TableCaption>c</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>h</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>f</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );
    for (const slot of Object.keys(LEGACY).filter((key) => key === "table" || key.startsWith("table-"))) {
      expect(set(classOf(container, slot)), slot).toEqual(set(LEGACY[slot]));
    }
    expect(container.querySelector("th")?.getAttribute("scope")).toBe("col");
  });

  it("matches the recipe objects", () => {
    expect(set(tabsSlots.list)).toEqual(set(LEGACY["tabs-list"]));
    expect(set(tabsSlots.trigger)).toEqual(set(LEGACY["tabs-trigger"]));
    expect(set(tabsSlots.content)).toEqual(set(LEGACY["tabs-content"]));
    expect(set(tableSlots.table)).toEqual(set(LEGACY.table));
    expect(set(tableSlots.container)).toEqual(set(LEGACY["table-container"]));
    expect(set(tableSlots.head)).toEqual(set(LEGACY["table-head"]));
  });

  it("lets a caller class win over a recipe class", () => {
    const { container } = render(<Table><TableBody><TableRow><TableCell className="px-6">x</TableCell></TableRow></TableBody></Table>);
    const classes = set(classOf(container, "table-cell"));
    expect(classes).toContain("px-6");
    expect(classes).not.toContain("px-3");
  });
});
