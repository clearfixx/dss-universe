import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fieldVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

import { NativeSelect } from "./choice-fields";
import { Input } from "./input";
import { Select, SelectTrigger } from "./select";
import { Textarea } from "./textarea";

/**
 * Frozen class strings of every field control. Step 1 extracted them
 * unchanged; step 2 deliberately unified the select trigger (marked below);
 * B-Final replaced the literal height and inline padding with the shared
 * control tokens (h-8 → h-(--dss-control-md), px-2.5 → px-(--dss-field-px)),
 * which resolve to the same computed values in the legacy and v1 scopes.
 * Change a control on purpose by updating the recipe and this table together,
 * in a reviewed design change.
 */
const LEGACY = {
  input:
    "[&[readonly]]:bg-muted [&[readonly]]:text-muted-foreground h-(--dss-control-md) w-full min-w-0 rounded-lg border border-input bg-field px-(--dss-field-px) py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-field-dark dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  textarea:
    "[&[readonly]]:bg-muted [&[readonly]]:text-muted-foreground flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-field px-(--dss-field-px) py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-field-dark dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  nativeSelect:
    "h-(--dss-control-md) min-w-0 rounded-lg border border-input bg-field px-(--dss-field-px) text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-field-dark",
  // Unified with the native select in package B step 2 (owner approved).
  selectTrigger:
    "flex items-center justify-between gap-2 h-(--dss-control-md) min-w-0 rounded-lg border border-input bg-field px-(--dss-field-px) text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-field-dark",
} as const;

const classSet = (value: string) => [...new Set(value.split(/\s+/).filter(Boolean))].sort();

describe("field recipe parity", () => {
  it.each(Object.keys(LEGACY) as (keyof typeof LEGACY)[])("%s: recipe output equals the frozen legacy classes", (control) => {
    expect(classSet(fieldVariants({ control }))).toEqual(classSet(LEGACY[control]));
  });

  it("renders the frozen classes in the real components", () => {
    const { container } = render(
      <>
        <Input />
        <Textarea />
        <NativeSelect />
        <Select>
          <SelectTrigger />
        </Select>
      </>,
    );
    const slot = (name: string) => container.querySelector(`[data-slot="${name}"]`)?.getAttribute("class") ?? "";
    expect(classSet(slot("input"))).toEqual(classSet(cn(LEGACY.input)));
    expect(classSet(slot("textarea"))).toEqual(classSet(cn(LEGACY.textarea)));
    expect(classSet(slot("native-select"))).toEqual(classSet(cn(LEGACY.nativeSelect)));
    expect(classSet(slot("select-trigger"))).toEqual(classSet(cn(LEGACY.selectTrigger)));
  });

  it("keeps caller classes winning over the recipe", () => {
    const { container } = render(<Input className="h-10 rounded-sm" />);
    const classes = classSet(container.querySelector("input")?.getAttribute("class") ?? "");
    expect(classes).toContain("h-10");
    expect(classes).toContain("rounded-sm");
    expect(classes).not.toContain("h-(--dss-control-md)");
    expect(classes).not.toContain("rounded-lg");
  });

  it("gives the select trigger the same box and states as the native select", () => {
    const layout = new Set(["flex", "items-center", "justify-between", "gap-2"]);
    const trigger = classSet(fieldVariants({ control: "selectTrigger" })).filter((name) => !layout.has(name));
    expect(trigger).toEqual(classSet(fieldVariants({ control: "nativeSelect" })));
  });

  it("keeps the shared surface on every control", () => {
    for (const control of Object.keys(LEGACY) as (keyof typeof LEGACY)[]) {
      const classes = classSet(fieldVariants({ control }));
      for (const shared of ["border", "border-input", "bg-field", "outline-none", "aria-invalid:border-destructive"]) {
        expect(classes).toContain(shared);
      }
    }
  });
});
