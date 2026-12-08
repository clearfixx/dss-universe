import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { workspaceSmokeMetadata } from "@/features/design-prototypes/workspace-smoke/metadata";

import { PrototypeViewer } from "./prototype-viewer";

const renderViewer = () => render(<PrototypeViewer metadata={workspaceSmokeMetadata} initialScope="legacy" initialScenario="default" initialViewport="full" />);
const frame = () => screen.getByTitle("Workspace Smoke Prototype preview") as HTMLIFrameElement;

describe("PrototypeViewer", () => {
  it("loads the standalone preview in an iframe with the chosen scope and scenario", async () => {
    renderViewer();
    expect(frame().getAttribute("src")).toBe("/command-deck/design/prototypes/workspace-smoke/preview?scope=legacy&scenario=default");
    fireEvent.change(screen.getByLabelText("Design scope"), { target: { value: "kanagawa" } });
    fireEvent.change(screen.getByLabelText("Scenario"), { target: { value: "long-content" } });
    expect(frame().getAttribute("src")).toContain("scope=kanagawa&scenario=long-content");
    expect(screen.getByRole("link", { name: /Open standalone preview/ })).toHaveAttribute("href", frame().getAttribute("src"));
  });

  it("uses real pixel widths for presets (no scaling) and the available width for full", async () => {
    renderViewer();
    expect(frame().style.width).toBe("100%");
    for (const [value, width] of [["mobile", "390px"], ["tablet", "768px"], ["laptop", "1280px"], ["desktop", "1440px"]] as const) {
      fireEvent.change(screen.getByLabelText("Viewport"), { target: { value } });
      expect(frame().style.width).toBe(width);
      expect(frame().style.transform).toBe("");
    }
  });

  it("Reset returns to the initial scenario and remounts the preview", async () => {
    renderViewer();
    const before = frame();
    fireEvent.change(screen.getByLabelText("Scenario"), { target: { value: "error" } });
    fireEvent.click(screen.getByRole("button", { name: /Reset/ }));
    expect((screen.getByLabelText("Scenario") as HTMLSelectElement).value).toBe("default");
    expect(frame().getAttribute("src")).toContain("scenario=default");
    expect(frame()).not.toBe(before);
  });

  it("does not change the global design scope, cookies or storage", async () => {
    const before = { attr: document.documentElement.outerHTML.length, cookie: document.cookie, storage: localStorage.length };
    renderViewer();
    fireEvent.change(screen.getByLabelText("Design scope"), { target: { value: "v1" } });
    expect(document.documentElement.hasAttribute("data-dss-design")).toBe(false);
    expect(document.body.hasAttribute("data-dss-design")).toBe(false);
    expect(document.cookie).toBe(before.cookie);
    expect(localStorage.length).toBe(before.storage);
    expect(before.attr).toBeGreaterThan(0);
  });
});
