/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-edit-form.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the account edit form: banned accounts cannot change status
 * directly, and save buttons stay disabled until something changes.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./user-admin-actions", () => ({
  banUserAccount: vi.fn(),
  setUserReadOnly: vi.fn(),
  setUserRoles: vi.fn(),
  updateUserAccount: vi.fn(),
}));
vi.mock("./ban-admin-actions", () => ({ liftBan: vi.fn() }));

import { UserEditForm, type EditableUserView } from "./user-edit-form";

const base: EditableUserView = {
  id: "u1",
  username: "alex",
  displayName: "Alex Nova",
  avatarUrl: null,
  bio: null,
  location: "Ukraine",
  website: null,
  status: "ACTIVE",
  isOnline: true,
  registeredLabel: "12 січ. 2024 р.",
  lastVisitLabel: "—",
  technologies: [],
  interests: [],
};

describe("UserEditForm", () => {
  afterEach(() => cleanup());

  it("keeps the save buttons disabled until a field changes", () => {
    render(
      <UserEditForm
        user={base}
        roles={[{ id: "r1", name: "admin", label: "Адмін" }]}
        currentRoleIds={["r1"]}
        rules={[]}
        activeBanId={null}
      />,
    );

    const save = screen.getByRole("button", { name: "Зберегти" }) as HTMLButtonElement;
    const saveRoles = screen.getByRole("button", { name: "Зберегти ролі" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(saveRoles.disabled).toBe(true);
  });

  it("locks the status select for a banned account and offers lift ban", () => {
    render(
      <UserEditForm
        user={{ ...base, status: "BANNED" }}
        roles={[]}
        currentRoleIds={[]}
        rules={[]}
        activeBanId="ban-1"
      />,
    );

    const select = screen.getByRole("combobox") as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Зняти бан" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Заблокувати" })).toBeNull();
  });
});
