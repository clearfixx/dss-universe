import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PrototypeMetadata } from "@/features/design-prototypes/types";

import { filterPrototypes, PrototypeCatalog } from "./prototype-catalog";

const make = (id: string, patch: Partial<PrototypeMetadata>): PrototypeMetadata => ({
  id, title: id, description: `${id} description`, module: "other", version: "0.1.0", status: "draft",
  scenarios: [{ id: "default", label: "Default" }, { id: "empty", label: "Empty" }], viewports: ["full"], ...patch,
});
const items = [
  make("alpha-screen", { title: "Alpha screen", module: "forum", status: "review" }),
  make("beta-screen", { title: "Beta screen", module: "newsroom" }),
];

describe("PrototypeCatalog", () => {
  it("shows title, module, version, status, scenarios and a preview link", () => {
    render(<PrototypeCatalog prototypes={items} />);
    expect(screen.getByText("Alpha screen")).toBeInTheDocument();
    expect(screen.getAllByText(/Version 0\.1\.0/)).toHaveLength(2);
    expect(screen.getAllByText("Scenarios: Default, Empty")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Open Alpha screen" })).toHaveAttribute("href", "/command-deck/design/prototypes/alpha-screen");
  });

  it("searches by name and filters by module and status, with an empty state", async () => {
    render(<PrototypeCatalog prototypes={items} />);
    fireEvent.change(screen.getByLabelText("Search prototypes by name"), { target: { value: "beta" } });
    expect(screen.queryByText("Alpha screen")).toBeNull();
    expect(screen.getByText("Beta screen")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search prototypes by name"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Filter by module"), { target: { value: "forum" } });
    expect(screen.getByText("Alpha screen")).toBeInTheDocument();
    expect(screen.queryByText("Beta screen")).toBeNull();
    fireEvent.change(screen.getByLabelText("Filter by status"), { target: { value: "approved" } });
    expect(screen.getByText("No prototypes found")).toBeInTheDocument();
  });

  it("filterPrototypes combines all criteria", () => {
    expect(filterPrototypes(items, "", "all", "review").map((item) => item.id)).toEqual(["alpha-screen"]);
    expect(filterPrototypes(items, " ALPHA ", "forum", "review")).toHaveLength(1);
    expect(filterPrototypes(items, "alpha", "newsroom", "all")).toEqual([]);
  });
});
