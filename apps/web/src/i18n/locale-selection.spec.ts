// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  canonicalizeSelection,
  localeCookieOptions,
  safeReturnPath,
} from "./locale-selection";

describe("canonicalizeSelection", () => {
  it("canonicalizes an active locale", () => {
    expect(canonicalizeSelection("en-us", ["uk", "en-US"])).toEqual({
      ok: true,
      locale: "en-US",
    });
  });

  it("rejects non-string input", () => {
    expect(canonicalizeSelection(42, ["uk"])).toEqual({
      ok: false,
      reason: "not-string",
    });
  });

  it("rejects invalid codes", () => {
    for (const value of ["../../etc", "en US", "", "x".repeat(40)]) {
      expect(canonicalizeSelection(value, ["uk"]).ok).toBe(false);
    }
  });

  it("rejects an inactive locale, even a well-formed one", () => {
    expect(canonicalizeSelection("de", ["uk", "en"])).toEqual({
      ok: false,
      reason: "not-active",
    });
  });
});

describe("localeCookieOptions", () => {
  it("is HttpOnly, same-site and root-scoped; secure follows the environment", () => {
    expect(localeCookieOptions(true)).toMatchObject({
      name: "dss_locale",
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: true,
    });
    expect(localeCookieOptions(false).secure).toBe(false);
  });
});

describe("safeReturnPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(safeReturnPath("/news/item?page=2")).toBe("/news/item?page=2");
  });

  it("rejects absolute and protocol-relative URLs and returns to the root", () => {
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

  it("rejects control characters and non-strings", () => {
    expect(safeReturnPath("/a\nb")).toBe("/");
    expect(safeReturnPath(undefined)).toBe("/");
  });
});
