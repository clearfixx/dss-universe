// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  applyLocaleChoice,
  localeCookieOptions,
  safeReturnPath,
} from "./locale-choice";

const confirmed = (codes: string[]) => async () => ({ codes, confirmed: true });

describe("applyLocaleChoice", () => {
  it("writes the canonical active locale as an HttpOnly cookie", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "en-us",
      confirmed(["uk", "en-US"]),
      write,
      true,
    );
    expect(result).toEqual({ ok: true, locale: "en-US" });
    expect(write).toHaveBeenCalledWith(
      "dss_locale",
      "en-US",
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        path: "/",
        sameSite: "lax",
      }),
    );
  });

  it("returns not-active and writes nothing for a deactivated locale", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "de",
      confirmed(["uk", "en"]),
      write,
      false,
    );
    expect(result).toEqual({ ok: false, reason: "not-active" });
    expect(write).not.toHaveBeenCalled();
  });

  it("returns invalid-code for a malformed value", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "../x",
      confirmed(["uk"]),
      write,
      false,
    );
    expect(result).toEqual({ ok: false, reason: "invalid-code" });
    expect(write).not.toHaveBeenCalled();
  });

  it("returns not-string for a non-string input", async () => {
    const result = await applyLocaleChoice(
      42,
      confirmed(["uk"]),
      vi.fn(),
      false,
    );
    expect(result).toEqual({ ok: false, reason: "not-string" });
  });

  it("does not change the cookie and reports unavailable when the API cannot confirm", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "en",
      async () => {
        throw new Error("down");
      },
      write,
      false,
    );
    expect(result).toEqual({ ok: false, reason: "unavailable" });
    expect(write).not.toHaveBeenCalled();
  });

  it("never decides on a stale (unconfirmed) list", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "en",
      async () => ({ codes: ["uk", "en"], confirmed: false }),
      write,
      false,
    );
    expect(result).toEqual({ ok: false, reason: "unavailable" });
    expect(write).not.toHaveBeenCalled();
  });

  it("cookie options are HttpOnly and root-scoped", () => {
    expect(localeCookieOptions(false)).toMatchObject({
      httpOnly: true,
      path: "/",
      secure: false,
    });
  });
});

describe("safeReturnPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(safeReturnPath("/news/item?page=2")).toBe("/news/item?page=2");
  });

  it("rejects absolute, protocol-relative and backslash forms", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "news",
      "",
    ]) {
      expect(safeReturnPath(value)).toBe("/");
    }
  });

  it("rejects encoded protocol-relative forms", () => {
    expect(safeReturnPath("/%2F%2Fevil.example")).toBe("/");
    expect(safeReturnPath("/%252F%252Fevil.example")).toBe("/");
    expect(safeReturnPath("/%5Cevil.example")).toBe("/");
  });

  it("rejects control characters, encoded control characters and non-strings", () => {
    expect(safeReturnPath("/a\nb")).toBe("/");
    expect(safeReturnPath("/a%0Ab")).toBe("/");
    expect(safeReturnPath(undefined)).toBe("/");
  });

  it("rejects malformed percent-encoding", () => {
    expect(safeReturnPath("/%E0%A4%A")).toBe("/");
  });
});
