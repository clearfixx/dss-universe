import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { avatarGroupSlots, avatarGroupVariants } from "@dss/design-system";

import { AvatarGroup, initialsOf, normalizeMax, overflowText, type AvatarGroupMember } from "./avatar-group";

const people = (count: number): AvatarGroupMember[] =>
  Array.from({ length: count }, (_, index) => ({ id: `u${index}`, name: `User Number${index}` }));

describe("AvatarGroup", () => {
  it("renders nothing for an empty collection", () => {
    const { container } = render(<AvatarGroup members={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([1, 2, 3])("renders %i avatars without an overflow indicator", (count) => {
    const { container } = render(<AvatarGroup members={people(count)} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(count);
    expect(container.querySelector('[data-slot="avatar-group-count"]')).toBeNull();
  });

  it("shows max avatars and the hidden count", () => {
    const { container } = render(<AvatarGroup members={people(5)} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(3);
    expect(container.querySelector('[data-slot="avatar-group-count"]')).toHaveTextContent("+2");
  });

  it("honours a custom max and treats invalid values as at least one", () => {
    const { container, rerender } = render(<AvatarGroup members={people(6)} max={4} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(4);
    rerender(<AvatarGroup members={people(6)} max={0} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(1);
  });

  it.each([
    [undefined, 3], [Number.NaN, 3], [Number.POSITIVE_INFINITY, 3], [Number.NEGATIVE_INFINITY, 3],
    [-5, 1], [0, 1], [2.9, 2], [0.5, 1], [10, 10],
  ])("normalizes max %s to %s", (input, expected) => {
    expect(normalizeMax(input)).toBe(expected);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("falls back to three avatars and a consistent label for max=%s", (max) => {
    const { container } = render(<AvatarGroup members={people(5)} max={max} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(3);
    expect(container.querySelector('[data-slot="avatar-group-count"]')).toHaveTextContent("+2");
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "User Number0, User Number1, User Number2, +2");
  });

  it("shows everyone without overflow when max exceeds the member count", () => {
    const { container } = render(<AvatarGroup members={people(2)} max={10} />);
    expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(2);
    expect(container.querySelector('[data-slot="avatar-group-count"]')).toBeNull();
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "User Number0, User Number1");
  });

  it("keeps a very large overflow inside the circle and the exact number in the label", () => {
    expect(overflowText(7)).toBe("+7");
    expect(overflowText(99)).toBe("+99");
    expect(overflowText(1234)).toBe("99+");
    render(<AvatarGroup members={people(1300)} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(expect.stringContaining("+1297"));
  });

  it("is one labelled image: no tab stops, no buttons, children hidden from the tree", () => {
    const { container } = render(<AvatarGroup members={[{ id: "a", name: "Олена Іваненко" }, { id: "b", name: "Petro Shevchenko" }]} />);
    const group = screen.getByRole("img");
    expect(group).toHaveAccessibleName("Олена Іваненко, Petro Shevchenko");
    expect(container.querySelectorAll("button, a, [tabindex]")).toHaveLength(0);
    for (const child of container.querySelectorAll('[data-slot="avatar"]')) expect(child).toHaveAttribute("aria-hidden", "true");
  });

  it("allows an explicit accessible name", () => {
    render(<AvatarGroup members={people(2)} label="Учасники теми" />);
    expect(screen.getByRole("img")).toHaveAccessibleName("Учасники теми");
  });

  it("falls back to initials when there is no image (or it cannot load)", () => {
    const { container } = render(<AvatarGroup members={[{ id: "a", name: "Олена Іваненко", imageUrl: "https://invalid.example/missing.png" }, { id: "b", name: "Petro" }]} />);
    const fallbacks = [...container.querySelectorAll('[data-slot="avatar-fallback"]')].map((node) => node.textContent);
    expect(fallbacks).toEqual(["ОІ", "P"]);
  });

  it("derives initials for Ukrainian, Latin, long and empty names", () => {
    expect(initialsOf("Олена Іваненко")).toBe("ОІ");
    expect(initialsOf("ґанок їжак")).toBe("ҐЇ");
    expect(initialsOf("Mary Jane Watson")).toBe("MW");
    expect(initialsOf("  single  ")).toBe("S");
    expect(initialsOf("A very long display name that keeps going")).toBe("AG");
    expect(initialsOf("   ")).toBe("?");
    expect(initialsOf("😀 !!")).toBe("?");
  });

  it("uses the shared recipe: 6px overlap, 2px ring in the surface colour, one size, no motion", () => {
    const { container } = render(<AvatarGroup members={people(5)} surface="card" />);
    const classes = container.querySelector('[data-slot="avatar-stack"]')!.className;
    expect(classes).toContain("-space-x-1.5");
    expect(classes).toContain("[--dss-avatar-ring:var(--card)]");
    expect(classes).toContain("*:data-[slot=avatar]:ring-2");
    expect(classes).not.toMatch(/shadow|gradient|transition|hover:/);
    for (const avatar of container.querySelectorAll('[data-slot="avatar"]')) expect(avatar).toHaveAttribute("data-size", "default");
    expect(container.querySelector('[data-slot="avatar-group-count"]')!.className).toContain(avatarGroupSlots.size.default);
    for (const surface of ["canvas", "card", "muted", "overlay"] as const) expect(avatarGroupVariants({ surface })).toContain("--dss-avatar-ring");
    expect(avatarGroupVariants({ surface: "muted" })).toContain("[--dss-avatar-fill:var(--card)]");
    expect(avatarGroupVariants({ surface: "card" })).toContain("[--dss-avatar-fill:var(--muted)]");
  });

  it("scales the count with the avatar size", () => {
    const { container } = render(<AvatarGroup members={people(5)} size="lg" />);
    expect(container.querySelector('[data-slot="avatar-group-count"]')!.className).toContain("size-10");
    for (const avatar of container.querySelectorAll('[data-slot="avatar"]')) expect(avatar).toHaveAttribute("data-size", "lg");
  });

  it("forwards extra props and class names without breaking the label", () => {
    render(<AvatarGroup members={people(2)} className="ml-2" data-testid="stack" />);
    expect(screen.getByTestId("stack")).toHaveClass("ml-2");
    expect(screen.getByTestId("stack")).toHaveAttribute("role", "img");
  });
});
