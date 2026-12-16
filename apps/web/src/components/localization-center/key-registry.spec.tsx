import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteAction = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/localization-center/localization-center-actions", () => ({
  createLocalizationKeyAction: vi.fn(),
  deleteLocalizationKeyAction: (...args: unknown[]) => deleteAction(...args),
  updateLocalizationKeyContextAction: vi.fn(),
  updateLocalizationKeySourceAction: vi.fn(),
}));

import { KeyRegistry } from "./key-registry";
import type { KeyView } from "@/features/localization-center/localization-center-model";

function keyView(overrides: Partial<KeyView>): KeyView {
  return {
    id: "row",
    generationId: "gen-1",
    key: "app.title",
    namespace: "app",
    origin: "CUSTOM",
    sourceUk: "Заголовок",
    sourceVersion: 1,
    context: null,
    version: 2,
    updatedAt: "2026-12-16T00:00:00.000Z",
    retiredAt: null,
    selectedStatus: null,
    translations: [],
    ...overrides,
  };
}

describe("KeyRegistry", () => {
  beforeEach(() => {
    deleteAction.mockReset();
  });

  it("keeps SYSTEM keys read-only", () => {
    render(<KeyRegistry keys={[keyView({ key: "sys.ok", origin: "SYSTEM" })]} />);
    expect(screen.getByLabelText("Джерело: sys.ok")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Видалити" })).toBeNull();
    expect(screen.getByText(/Системний ключ/)).toBeInTheDocument();
  });

  it("keeps retired keys read-only", () => {
    render(<KeyRegistry keys={[keyView({ retiredAt: "2026-12-01T00:00:00.000Z" })]} />);
    expect(screen.getByLabelText("Джерело: app.title")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Видалити" })).toBeNull();
    expect(screen.getByText("Архівований ключ лише для читання.")).toBeInTheDocument();
  });

  it("does not delete a CUSTOM key unless the administrator confirms", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<KeyRegistry keys={[keyView({})]} />);
    fireEvent.click(screen.getByRole("button", { name: "Видалити" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(deleteAction).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});
