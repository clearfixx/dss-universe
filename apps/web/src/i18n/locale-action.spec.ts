// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: () => undefined }),
}));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("./catalog-source", () => ({
  createPageLocalization: () => ({ activeLocales: async () => ["uk"] }),
}));

import { applyLocaleChoice } from "./locale-action";

describe("applyLocaleChoice", () => {
  it("writes the canonical active locale as an HttpOnly cookie", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "en-us",
      async () => ["uk", "en-US"],
      write,
      true,
    );
    expect(result).toEqual({ ok: true, locale: "en-US" });
    expect(write).toHaveBeenCalledWith(
      "dss_locale",
      "en-US",
      expect.objectContaining({ httpOnly: true, secure: true, path: "/" }),
    );
  });

  it("does not write a cookie for an inactive locale", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "de",
      async () => ["uk", "en"],
      write,
      false,
    );
    expect(result).toEqual({ ok: false, reason: "not-active" });
    expect(write).not.toHaveBeenCalled();
  });

  it("does not write a cookie for an invalid value", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "../x",
      async () => ["uk"],
      write,
      false,
    );
    expect(result.ok).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses to change the locale when the registry is unavailable", async () => {
    const write = vi.fn();
    const result = await applyLocaleChoice(
      "en",
      async () => {
        throw new Error("down");
      },
      write,
      false,
    );
    expect(result.ok).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });
});
