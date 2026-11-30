/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-signature.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the signature display, the owner's form and the admin switch.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./forum-signature-actions", () => ({
  saveOwnSignature: vi.fn(),
  setSignaturesEnabled: vi.fn(),
}));

import { SignatureSwitch } from "@/features/command-deck/signature-switch";
import { SignatureSettingsForm } from "@/features/settings/signature-settings";

import { ForumSignature } from "./forum-signature";
import { setSignaturesEnabled } from "./forum-signature-actions";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("forum signatures", () => {
  it("shows plain text and never makes a link", () => {
    const { container } = render(
      <ForumSignature text={"Build.\nhttps://spam.test <b>x</b>"} />,
    );
    expect(screen.getByLabelText("Підпис автора").textContent).toContain(
      "https://spam.test <b>x</b>",
    );
    expect(container.querySelector("a, b")).toBeNull();
    cleanup();
    expect(render(<ForumSignature text={null} />).container.innerHTML).toBe("");
  });

  it("tells a banned member why and locks the field", () => {
    render(
      <SignatureSettingsForm
        initial={{
          text: "x",
          enabled: true,
          ban: { reason: "реклама", expiresAt: null },
        }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "безстроково. Причина: реклама",
    );
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Зберегти підпис" }),
    ).toBeDisabled();
  });

  it("refuses more than three lines before sending", () => {
    render(<SignatureSettingsForm initial={{ text: "", enabled: true }} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "1\n2\n3\n4" },
    });
    expect(
      screen.getByRole("button", { name: "Зберегти підпис" }),
    ).toBeDisabled();
  });

  it("switches signatures off", async () => {
    vi.mocked(setSignaturesEnabled).mockResolvedValue({
      ok: true,
      data: false,
    });
    render(<SignatureSwitch initial />);
    const toggle = screen.getByRole("switch");
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(toggle.getAttribute("aria-checked")).toBe("false"),
    );
    expect(setSignaturesEnabled).toHaveBeenCalledWith(false);
  });
});
