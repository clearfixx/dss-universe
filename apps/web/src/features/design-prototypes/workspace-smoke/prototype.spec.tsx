import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Prototype from "./prototype";
import { workspaceSmokeMetadata } from "./metadata";

describe("Workspace Smoke Prototype", () => {
  it("declares exactly the registered scenarios", () => {
    expect(workspaceSmokeMetadata.scenarios.map((s) => s.id)).toEqual(["default", "loading", "empty", "error", "long-content"]);
  });

  it("renders items by default and filters them locally", async () => {
    render(<Prototype scenario="default" />);
    expect(screen.getAllByTestId("smoke-item")).toHaveLength(6);
    fireEvent.change(screen.getByLabelText("Search items"), { target: { value: "overlay" } });
    expect(screen.getAllByTestId("smoke-item")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search items"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Search items"), { target: { value: "zzz" } });
    expect(screen.getByText("Nothing matches")).toBeInTheDocument();
  });

  it.each([
    ["loading", () => screen.getByRole("status", { name: "Loading items" })],
    ["empty", () => screen.getByText("No items yet")],
    ["error", () => screen.getByRole("alert")],
    ["long-content", () => screen.getAllByTestId("smoke-item")[0]!],
  ])("renders the %s scenario with shared components", (scenario, probe) => {
    render(<Prototype scenario={scenario} />);
    expect(probe()).toBeInTheDocument();
  });

  it("opens the dialog and keeps its action local", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<Prototype scenario="default" />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" }).find((button) => button.textContent === "Close")!);
    expect(screen.getByTestId("smoke-log")).toHaveTextContent("Dialog closed");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
