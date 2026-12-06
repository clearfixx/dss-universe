import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fieldVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

import { NativeSelect } from "./choice-fields";
import { Input } from "./input";
import { Select, SelectTrigger } from "./select";
import { Textarea } from "./textarea";

/**
 * Package B step 1 is an extraction: each field keeps exactly the classes it
 * had before the shared recipe existed. These strings are the frozen
 * pre-extraction values. Change a control on purpose by updating the recipe
 * and this table together, in a reviewed design change.
 */
const LEGACY = {
  input:
    "h-8 w-full min-w-0 rounded-lg border border-input bg-field px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-field-dark dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  textarea:
    "flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-field px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-field-dark dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  nativeSelect:
    "h-8 min-w-0 rounded-lg border border-input bg-field px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-field-dark",
  selectTrigger:
    "flex h-9 min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:border-destructive",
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
    expect(classes).not.toContain("h-8");
    expect(classes).not.toContain("rounded-lg");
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
