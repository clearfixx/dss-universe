/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/users-admin-list.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the users table: icon-only actions with labels, the online dot
 * label, the empty state, and that the edit button is a placeholder.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./ban-admin-actions", () => ({ liftBan: vi.fn() }));
vi.mock("./user-admin-actions", () => ({
  banUserAccount: vi.fn(),
  setUserReadOnly: vi.fn(),
}));

import { UsersAdminList, type AdminUserView } from "./users-admin-list";

const user = (overrides: Partial<AdminUserView> = {}): AdminUserView => ({
  id: "u1",
  username: "alex",
  displayName: "Alex Nova",
  avatarUrl: null,
  registeredLabel: "12 січ. 2024 р.",
  lastVisitLabel: "—",
  isOnline: true,
  roles: ["admin"],
  ipAddress: "10.0.0.1",
  userAgent: "Firefox",
  ...overrides,
});

describe("UsersAdminList", () => {
  afterEach(() => cleanup());

  it("shows the online dot label and icon-only actions with labels", () => {
    render(
      <UsersAdminList users={[user()]} rules={[{ id: "r1", code: "1", text: "Спам" }]} />,
    );

    expect(screen.getByRole("img", { name: "Онлайн" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Редагувати" }).getAttribute("href")).toBe("/command-deck/users/u1");
    expect(screen.getByRole("button", { name: "Заблокувати" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Режим тільки читання" }),
    ).toBeTruthy();
    expect(screen.getByText("10.0.0.1")).toBeTruthy();
  });

  it("marks offline users with the offline label", () => {
    render(<UsersAdminList users={[user({ isOnline: false })]} rules={[]} />);

    expect(screen.getByRole("img", { name: "Офлайн" })).toBeTruthy();
  });

  it("renders the empty state when there are no users", () => {
    render(<UsersAdminList users={[]} rules={[]} />);

    expect(screen.getByText("Користувачів немає.")).toBeTruthy();
  });
});
