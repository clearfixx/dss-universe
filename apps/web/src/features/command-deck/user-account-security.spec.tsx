/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-account-security.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the password block: both fields are required, must match, and
 * the new password needs the minimum length before the save is enabled.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./user-admin-actions", () => ({
  changeUserEmail: vi.fn(),
  setUserPassword: vi.fn(),
}));

import { UserAccountSecurity, type AccountSecurityView } from "./user-account-security";

const account: AccountSecurityView = {
  userId: "u1",
  email: "alex@example.com",
  emailVerifiedLabel: null,
  loginFailedAttempts: 0,
  loginLockedLabel: null,
  deactivatedLabel: null,
  twoFactorEnabled: false,
  followerCount: 0,
  followingCount: 0,
  authVersion: 0,
  updatedLabel: "—",
  sessions: [],
};

describe("UserAccountSecurity password block", () => {
  afterEach(() => cleanup());

  it("enables the password save only for a matching password of at least 8 characters", () => {
    render(<UserAccountSecurity account={account} />);

    const [password, repeat] = screen.getAllByLabelText(/пароль/i, {
      selector: "input",
    }) as HTMLInputElement[];
    const save = screen.getByRole("button", { name: "Змінити пароль" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.change(password, { target: { value: "short" } });
    fireEvent.change(repeat, { target: { value: "short" } });
    expect(save.disabled).toBe(true);
    expect(screen.getByText("Мінімум 8 символів.")).toBeTruthy();

    fireEvent.change(password, { target: { value: "longenough1" } });
    fireEvent.change(repeat, { target: { value: "different1" } });
    expect(save.disabled).toBe(true);
    expect(screen.getByText("Паролі не співпадають.")).toBeTruthy();

    fireEvent.change(repeat, { target: { value: "longenough1" } });
    expect(save.disabled).toBe(false);
  });

  it("renders both password inputs as password fields", () => {
    render(<UserAccountSecurity account={account} />);

    const passwordInputs = document.querySelectorAll('input[type="password"]');
    expect(passwordInputs.length).toBe(2);
  });
});
