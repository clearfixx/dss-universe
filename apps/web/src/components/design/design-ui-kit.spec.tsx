import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DesignUiKit } from "./design-ui-kit";

describe("DSS UI Kit", () => {
  it("renders the real scoped reference sections", () => {
    const { container } = render(<DesignUiKit />);
    expect(container.querySelector('[data-dss-design="kanagawa"]')).toBeInTheDocument();
    for (const title of ["Foundations", "Controls", "Data display", "Overlays", "Navigation", "Feedback", "Patterns", "Component catalog", "Colour proposal"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(screen.getByRole("table", { name: "Illustrative service states — not live telemetry." })).toBeInTheDocument();
  });

  it("switches only the local preview palette", () => {
    const { container } = render(<DesignUiKit />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Preview palette" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Previous v1" }));
    expect(container.querySelector('[data-dss-design="v1"]')).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-dss-design");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Preview palette" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Kanagawa Hybrid · Balanced" }));
    expect(container.querySelector('[data-dss-design="kanagawa"]')).toBeInTheDocument();
  });

  it("shows separate control samples and native disabled states", () => {
    render(<DesignUiKit />);
    for (const name of ["Variants", "Sizes", "Icon buttons", "Interactive states"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("checkbox", { name: "Disabled option" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Disabled$/ })).toBeDisabled();
  });

  it("updates local demo state and resets it", () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Add demo item" }));
    expect(screen.getByText("Local button clicks: 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Digest" }));
    expect(screen.getByRole("switch", { name: "Digest" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Reset preview" }));
    expect(screen.getByText("Local button clicks: 0")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Digest" })).not.toBeChecked();
  });

  it("opens an actual scoped dialog portal", async () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = await screen.findByRole("dialog", { name: "Demo dialog" });
    expect(dialog).toHaveAttribute("data-dss-design", "kanagawa");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close preview" }));
  });
  it("opens scoped popover and confirmation portals", async () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Open popover" }));
    const popover = await screen.findByRole("dialog", { name: "Demo popover" });
    expect(popover).toHaveAttribute("data-dss-design", "kanagawa");
    fireEvent.click(within(popover).getByRole("button", { name: "Close popover" }));
    fireEvent.click(screen.getByRole("button", { name: "Open confirmation" }));
    const confirmation = await screen.findByRole("alertdialog", { name: "Demo confirmation" });
    expect(confirmation).toHaveAttribute("data-dss-design", "kanagawa");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Confirm" }));
    expect(screen.getByText(/Confirmation accepted/)).toBeInTheDocument();
  });
  it("switches tabs and expands accordion items locally", () => {
    render(<DesignUiKit />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Details" }), { button: 0, ctrlKey: false });
    expect(screen.getByRole("tabpanel", { name: "Details" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Unavailable" })).toBeDisabled();
    const trigger = screen.getByRole("button", { name: "Example context" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Additional navigation information.")).toBeVisible();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
  it("removes a demo tag and exposes native progress semantics", () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Design" }));
    expect(screen.queryByRole("button", { name: "Remove Design" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Frontend" })).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "Example progress" })).toHaveAttribute("value", "65");
    expect(screen.getByRole("progressbar", { name: "Indeterminate progress" })).not.toHaveAttribute("value");
  });
  it("keeps feedback retry local and resets it", () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Retry example" }));
    expect(screen.getByText("Example retry completed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset preview" }));
    expect(screen.queryByText("Example retry completed")).not.toBeInTheDocument();
  });
  it("dismisses local toast messages", () => {
    render(<DesignUiKit />);
    fireEvent.click(screen.getByRole("button", { name: "Show example toast" }));
    expect(screen.getByText("Example saved successfully")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss example toast" }));
    expect(screen.queryByText("Example saved successfully")).not.toBeInTheDocument();
  });

  it("preserves the alternate palette in a popover portal", async () => {
    render(<DesignUiKit />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Preview palette" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Previous v1" }));
    fireEvent.click(screen.getByRole("button", { name: "Open popover" }));
    const popover = await screen.findByRole("dialog", { name: "Demo popover" });
    expect(popover).toHaveAttribute("data-dss-design", "v1");
    fireEvent.keyDown(popover, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Demo popover" })).not.toBeInTheDocument();
  });

  it("supports page selection and manual page entry", () => {
    render(<DesignUiKit />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Вибрати сторінку" }), { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toHaveAttribute("data-dss-design", "kanagawa");
    fireEvent.click(screen.getByRole("option", { name: "8" }));
    expect(screen.getByRole("button", { name: "Сторінка 8" })).toHaveAttribute("aria-current", "page");
    const input = screen.getByRole("spinbutton", { name: "Номер сторінки" });
    fireEvent.change(input, { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: /^Перейти$/ }));
    expect(screen.getByRole("button", { name: /Вперед/ })).toBeDisabled();
  });
});
