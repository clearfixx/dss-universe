import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { choiceVariants, labelVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

import { Checkbox, Label, Radio, Switch } from "./choice-fields";

/**
 * Package B-Final, choice controls: these are the class strings Checkbox, Radio,
 * Switch and Label rendered before the shared recipe existed. B-Final replaced
 * only the dimensions with the shared control tokens (size-4 → size-(--dss-choice-size),
 * h-5 w-9 → switch height/width tokens, thumb size-3.5 → switch thumb token); the
 * tokens resolve to the same computed values in the legacy and v1 scopes. Change a
 * control on purpose by updating the recipe and this table together.
 */
const LEGACY_BOX =
  "size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:outline-destructive";
const LEGACY_SWITCH =
  "relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full border border-input bg-muted transition-colors before:absolute before:top-[calc((var(--dss-switch-height)-var(--dss-switch-thumb)-2px)/2)] before:left-0.5 before:size-3.5 before:rounded-full before:bg-foreground before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-[calc(var(--dss-switch-width)-var(--dss-switch-thumb)-6px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none motion-reduce:before:transition-none forced-colors:appearance-auto";
const LEGACY_LABEL = "text-sm font-medium text-foreground";

const tokenised = (value: string) =>
  value
    .replace("size-4 ", "size-(--dss-choice-size) ")
    .replace("relative h-5 w-9", "relative h-(--dss-switch-height) w-(--dss-switch-width)")
    .replace("before:size-3.5", "before:size-(--dss-switch-thumb)");

const set = (value: string | null | undefined) => [...new Set((value ?? "").split(/\s+/).filter(Boolean))].sort();

describe("choice recipe parity", () => {
  it("renders Checkbox and Radio with the legacy classes plus the choice-size token", () => {
    const { container } = render(<><Checkbox /><Radio /></>);
    for (const slot of ["checkbox", "radio"]) {
      expect(set(container.querySelector(`[data-slot="${slot}"]`)?.getAttribute("class"))).toEqual(set(cn(tokenised(LEGACY_BOX))));
    }
  });

  it("renders Switch with the legacy classes plus the switch tokens", () => {
    const { container } = render(<Switch />);
    expect(set(container.querySelector('[data-slot="switch"]')?.getAttribute("class"))).toEqual(set(cn(tokenised(LEGACY_SWITCH))));
  });

  it("renders Label with the legacy classes", () => {
    const { container } = render(<Label>Name</Label>);
    expect(set(container.querySelector("label")?.getAttribute("class"))).toEqual(set(LEGACY_LABEL));
    expect(set(labelVariants())).toEqual(set(LEGACY_LABEL));
  });

  it("keeps the native input contract: type, role, name, value, checked and form reset", () => {
    const { container } = render(
      <form>
        <Checkbox name="c" value="1" defaultChecked />
        <Radio name="r" value="x" />
        <Switch name="s" defaultChecked />
      </form>,
    );
    const [checkbox, radio, toggle] = [...container.querySelectorAll("input")] as HTMLInputElement[];
    expect([checkbox.type, radio.type, toggle.type]).toEqual(["checkbox", "radio", "checkbox"]);
    expect(toggle.getAttribute("role")).toBe("switch");
    expect([checkbox.name, radio.name, toggle.name]).toEqual(["c", "r", "s"]);
    expect(checkbox.value).toBe("1");
    expect(checkbox.checked).toBe(true);
    fireEvent.click(radio);
    expect(radio.checked).toBe(true);
    container.querySelector("form")?.reset();
    expect([checkbox.checked, radio.checked, toggle.checked]).toEqual([true, false, true]);
  });

  it("lets caller classes win and keeps the invalid outline off the switch", () => {
    const { container } = render(<><Checkbox className="size-6" /><Switch /></>);
    const box = set(container.querySelector('[data-slot="checkbox"]')?.getAttribute("class"));
    expect(box).toContain("size-6");
    expect(box).not.toContain("size-(--dss-choice-size)");
    expect(set(choiceVariants({ control: "switch" }))).not.toContain("aria-invalid:outline-destructive");
  });
});
