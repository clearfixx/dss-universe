/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web UI
 * 📄 File: apps/web/src/components/ui/button.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the baseline interaction and accessibility contract of Button.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buttonVariants as sharedButtonVariants } from "@dss/design-system";

import { Button, buttonVariants } from "./button";

describe("Button", () => {
  it("renders an accessible button and forwards clicks", () => {
    const onClick = vi.fn();

    render(<Button onClick={onClick}>Enter Station</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Enter Station" }));

    expect(onClick).toHaveBeenCalledOnce();
  });
  it("preserves caller classes, ref and native disabled behavior", () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();

    render(
      <Button ref={ref} disabled onClick={onClick} className="rounded-full">
        Disabled action
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Disabled action" });
    expect(ref.current).toBe(button);
    expect(button.classList.contains("rounded-full")).toBe(true);
    expect(button.classList.contains("rounded-lg")).toBe(false);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("preserves the asChild link contract", () => {
    render(
      <Button asChild variant="link">
        <a href="#community">Community</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Community" });
    expect(link.getAttribute("href")).toBe("#community");
    expect(link.getAttribute("data-variant")).toBe("link");
  });
});

describe("shared Button recipe", () => {
  const variants = {
    default: "bg-primary",
    outline: "border-border",
    secondary: "bg-(--dss-button-secondary-bg)",
    ghost: "hover:bg-muted",
    destructive: "text-destructive-soft",
    "destructive-solid": "bg-destructive",
    link: "text-link",
  } as const;
  const sizes = {
    default: "h-(--dss-control-md)",
    xs: "h-(--dss-control-xs)",
    sm: "h-(--dss-control-sm)",
    lg: "h-(--dss-control-lg)",
    icon: "size-(--dss-control-md)",
    "icon-xs": "size-(--dss-control-xs)",
    "icon-sm": "size-(--dss-control-sm)",
    "icon-lg": "size-(--dss-control-lg)",
  } as const;

  it("solid destructive uses the destructive foreground and lightens (not alpha-darkens) on hover and active", () => {
    render(<Button variant="destructive-solid">Delete</Button>);
    const classes = screen.getByRole("button", { name: "Delete" }).className;
    expect(classes).toContain("text-destructive-foreground");
    expect(classes).toContain("hover:bg-[color-mix(in_oklab,var(--destructive),var(--foreground)_10%)]");
    expect(classes).toContain("active:bg-[color-mix(in_oklab,var(--destructive),var(--foreground)_16%)]");
    expect(classes).not.toMatch(/hover:bg-destructive\/\d+/);
  });

  it("tinted destructive keeps its fills but uses the soft status text role (AA)", () => {
    render(<Button variant="destructive">Tinted</Button>);
    const classes = screen.getByRole("button", { name: "Tinted" }).className;
    expect(classes).toContain("bg-destructive/10");
    expect(classes).toContain("text-destructive-soft");
    expect(classes).toContain("hover:bg-destructive/20");
    expect(classes).toContain("dark:hover:bg-destructive/30");
    expect(classes).not.toMatch(/(^| )text-destructive( |$)/);
    expect(classes).not.toContain("text-destructive-foreground");
  });

  it("lets a caller height and width win over the size token classes", () => {
    render(<Button size="lg" className="h-12 px-6">Wide</Button>);
    const classes = screen.getByRole("button", { name: "Wide" }).className.split(" ");
    expect(classes).toContain("h-12");
    expect(classes).toContain("px-6");
    expect(classes).not.toContain("h-(--dss-control-lg)");
    expect(classes).not.toContain("px-(--dss-control-px-lg)");
  });

  it("preserves the public recipe export and defaults", () => {
    expect(buttonVariants).toBe(sharedButtonVariants);
    expect(buttonVariants()).toBe(
      buttonVariants({ variant: "default", size: "default" }),
    );
  });

  for (const variant of Object.keys(variants) as (keyof typeof variants)[]) {
    for (const size of Object.keys(sizes) as (keyof typeof sizes)[]) {
      it(`renders ${variant}/${size} with the expected classes and slots`, () => {
        render(<Button variant={variant} size={size}>Action</Button>);
        const button = screen.getByRole("button", { name: "Action" });
        expect(button.getAttribute("data-slot")).toBe("button");
        expect(button.getAttribute("data-variant")).toBe(variant);
        expect(button.getAttribute("data-size")).toBe(size);
        expect(button.classList.contains(variants[variant])).toBe(true);
        expect(button.classList.contains(sizes[size])).toBe(true);
      });
    }
  }
});
