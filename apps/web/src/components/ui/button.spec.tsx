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
    secondary: "bg-secondary",
    ghost: "hover:bg-muted",
    destructive: "text-destructive",
    link: "text-link",
  } as const;
  const sizes = {
    default: "h-8",
    xs: "h-6",
    sm: "h-7",
    lg: "h-9",
    icon: "size-8",
    "icon-xs": "size-6",
    "icon-sm": "size-7",
    "icon-lg": "size-9",
  } as const;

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
