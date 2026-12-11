// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/apollo/rsc-client", () => ({
  getClient: () => ({ query: state.query }),
}));

import {
  LOCALIZATION_REQUEST_TIMEOUT_MS,
  loadActiveLocales,
  loadPublishedMessages,
  toActiveLocaleCodes,
  toFlatMessages,
} from "./catalog-source";

afterEach(() => {
  state.query.mockReset();
});

describe("toActiveLocaleCodes", () => {
  it("canonicalizes codes, drops invalid ones and always keeps uk", () => {
    expect(
      toActiveLocaleCodes([{ code: "en-us" }, { code: "bad code!" }]),
    ).toEqual(["uk", "en-US"]);
  });

  it("returns uk when the response is empty or missing", () => {
    expect(toActiveLocaleCodes([])).toEqual(["uk"]);
    expect(toActiveLocaleCodes(null)).toEqual(["uk"]);
  });

  it("does not duplicate uk", () => {
    expect(toActiveLocaleCodes([{ code: "uk" }, { code: "UK" }])).toEqual([
      "uk",
    ]);
  });
});

describe("toFlatMessages", () => {
  it("keeps string keys and values and skips malformed entries", () => {
    expect(
      toFlatMessages([
        { key: "a.b", value: "Текст" },
        { key: 3, value: "x" },
        { key: "c", value: null },
      ]),
    ).toEqual({ "a.b": "Текст" });
  });

  it("returns an empty map for a missing list", () => {
    expect(toFlatMessages(undefined)).toEqual({});
  });
});

describe("loadActiveLocales", () => {
  it("reads the public active locales with a request timeout", async () => {
    state.query.mockResolvedValue({
      data: { localizationActiveLocales: [{ code: "uk" }] },
    });
    await expect(loadActiveLocales()).resolves.toEqual(["uk"]);
    const options = state.query.mock.calls[0][0];
    expect(options.context.fetchOptions.signal).toBeInstanceOf(AbortSignal);
    expect(LOCALIZATION_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
  });

  it("propagates an API error so the caller can fall back", async () => {
    state.query.mockRejectedValue(new Error("Connection refused"));
    await expect(loadActiveLocales()).rejects.toThrow("Connection refused");
  });
});

describe("loadPublishedMessages", () => {
  it("maps the published catalog to flat messages for the requested locale", async () => {
    state.query.mockResolvedValue({
      data: {
        localizationCatalog: {
          locale: "en",
          version: 4,
          messages: [{ key: "greeting", value: "Hello" }],
        },
      },
    });
    await expect(loadPublishedMessages("en")).resolves.toEqual({
      greeting: "Hello",
    });
    expect(state.query.mock.calls[0][0].variables).toEqual({ locale: "en" });
  });

  it("propagates NOT_FOUND for a disabled or unknown locale", async () => {
    state.query.mockRejectedValue(
      Object.assign(new Error("Language is not available."), {
        extensions: { code: "NOT_FOUND" },
      }),
    );
    await expect(loadPublishedMessages("de")).rejects.toThrow(
      "Language is not available.",
    );
  });

  it("rejects an empty response instead of returning a partial catalog", async () => {
    state.query.mockResolvedValue({ data: { localizationCatalog: null } });
    await expect(loadPublishedMessages("en")).rejects.toThrow(
      "localization catalog is empty",
    );
  });
});
