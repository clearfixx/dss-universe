import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { badgeVariants, tagRemoveButton, tagVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

import { Badge } from "./badge";
import { Tag } from "./tag";

/**
 * Package B, badge and tag: extraction only. These are the class strings the
 * Badge variants, Tag and the Tag remove button rendered before the shared
 * recipe existed. Change a chip on purpose by updating the recipe and this
 * table together, in a reviewed design change.
 */
const BADGE_BASE =
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-badge border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!";

const LEGACY_VARIANTS: Record<string, string> = {
  default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
  secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
  destructive:
    "bg-destructive/10 text-destructive-soft focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
  success: "bg-success/10 text-success-soft",
  warning: "bg-warning/10 text-warning-soft",
  info: "bg-brand-cyan/10 text-info-soft",
  outline: "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
  ghost: "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
  link: "text-link underline-offset-4 hover:underline",
};

const LEGACY_TAG =
  "inline-flex max-w-full items-center gap-1 rounded-badge bg-secondary px-2 py-1 text-xs text-secondary-foreground";
const LEGACY_TAG_REMOVE = "shrink-0 rounded-sm p-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";

const set = (value: string | null | undefined) => [...new Set((value ?? "").split(/\s+/).filter(Boolean))].sort();

describe("badge and tag recipe parity", () => {
  it.each(Object.keys(LEGACY_VARIANTS))("Badge %s renders the frozen class set", (variant) => {
    const { container } = render(<Badge variant={variant as "default"}>x</Badge>);
    const rendered = container.querySelector('[data-slot="badge"]')?.getAttribute("class");
    expect(set(rendered)).toEqual(set(cn(BADGE_BASE, LEGACY_VARIANTS[variant])));
    expect(set(cn(badgeVariants({ variant: variant as "default" })))).toEqual(set(rendered));
  });

  it("Badge defaults to the default variant", () => {
    expect(set(cn(badgeVariants()))).toEqual(set(cn(BADGE_BASE, LEGACY_VARIANTS.default)));
  });

  it("Tag and its remove button render the frozen class sets", () => {
    const { container } = render(<Tag onRemove={() => undefined}>x</Tag>);
    expect(set(container.querySelector('[data-slot="tag"]')?.getAttribute("class"))).toEqual(set(LEGACY_TAG));
    expect(set(container.querySelector("button")?.getAttribute("class"))).toEqual(set(LEGACY_TAG_REMOVE));
    expect(set(tagVariants())).toEqual(set(LEGACY_TAG));
    expect(set(tagRemoveButton)).toEqual(set(LEGACY_TAG_REMOVE));
  });

  it("lets a caller class win over the Tag recipe", () => {
    const { container } = render(<Tag className="px-4">x</Tag>);
    const classes = set(container.querySelector('[data-slot="tag"]')?.getAttribute("class"));
    expect(classes).toContain("px-4");
    expect(classes).not.toContain("px-2");
  });
});
