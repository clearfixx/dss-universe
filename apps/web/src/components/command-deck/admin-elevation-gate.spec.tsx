import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/admin-elevation/admin-elevation-actions", () => ({
  elevateAdminSessionAction: vi.fn(),
}));

import { AdminElevationGate } from "./admin-elevation-gate";

describe("AdminElevationGate", () => {
  it("shows the password form when locked without a reason", () => {
    render(<AdminElevationGate unavailable={false} lockReason={null} />);
    expect(screen.getByLabelText("Поточний пароль")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Відкрити адміністрування" })).toBeInTheDocument();
  });

  it("explains the idle lock reason and still asks for the password", () => {
    render(<AdminElevationGate unavailable={false} lockReason="IDLE" />);
    expect(screen.getByText(/бездіяльн/)).toBeInTheDocument();
    expect(screen.getByLabelText("Поточний пароль")).toBeInTheDocument();
  });

  it("hides the form and shows the unavailable state when storage is down", () => {
    render(<AdminElevationGate unavailable lockReason={null} />);
    expect(screen.queryByLabelText("Поточний пароль")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("тимчасово недоступний");
  });
});
