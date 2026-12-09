import { describe, expect, it } from "vitest";

import {
  extractPlaceholders,
  mergePublishedMessages,
  unflattenMessages,
} from "./catalog";
import { normalizeLocaleCode, resolveLocale } from "./locales";

describe("normalizeLocaleCode", () => {
  it("canonicalizes language and region casing", () => {
    expect(normalizeLocaleCode(" EN-us ")).toBe("en-US");
    expect(normalizeLocaleCode("uk")).toBe("uk");
  });

  it("rejects values that are not language tags", () => {
    expect(normalizeLocaleCode("../etc")).toBeNull();
    expect(normalizeLocaleCode("")).toBeNull();
  });
});

describe("resolveLocale", () => {
  it("uses only active locales and falls back to Ukrainian", () => {
    expect(resolveLocale("en", ["uk", "en"])).toBe("en");
    expect(resolveLocale("de", ["uk", "en"])).toBe("uk");
    expect(resolveLocale(undefined, ["uk"])).toBe("uk");
    expect(resolveLocale("bad value!", ["uk", "en"])).toBe("uk");
  });
});

describe("mergePublishedMessages", () => {
  const fallback = {
    "auth.login.submit": "Увійти до акаунта",
    "auth.greeting": "Привіт, {name}",
  };

  it("keeps the fallback when no published value exists", () => {
    expect(mergePublishedMessages(fallback, {})).toEqual(fallback);
  });

  it("uses a published non-blank value that keeps placeholders", () => {
    const merged = mergePublishedMessages(fallback, {
      "auth.login.submit": "Sign in",
      "auth.greeting": "Hi, {name}",
    });
    expect(merged["auth.login.submit"]).toBe("Sign in");
    expect(merged["auth.greeting"]).toBe("Hi, {name}");
  });

  it("ignores blank values and values that drop a placeholder", () => {
    const merged = mergePublishedMessages(fallback, {
      "auth.login.submit": "   ",
      "auth.greeting": "Hi there",
    });
    expect(merged["auth.login.submit"]).toBe("Увійти до акаунта");
    expect(merged["auth.greeting"]).toBe("Привіт, {name}");
  });

  it("ignores keys that are not in the fallback registry", () => {
    const merged = mergePublishedMessages(fallback, { "unknown.key": "x" });
    expect(Object.keys(merged)).toEqual(Object.keys(fallback));
  });
});

describe("unflattenMessages", () => {
  it("nests dotted keys", () => {
    expect(unflattenMessages({ "auth.login.submit": "A", "auth.x": "B" })).toEqual({
      auth: { login: { submit: "A" }, x: "B" },
    });
  });

  it("rejects a key that is both a value and a namespace", () => {
    expect(() => unflattenMessages({ a: "1", "a.b": "2" })).toThrow();
    expect(() => unflattenMessages({ "a.b": "2", a: "1" })).toThrow();
  });
});

describe("extractPlaceholders", () => {
  it("lists named placeholders", () => {
    expect(extractPlaceholders("{a} and {b_2}, not {2x}")).toEqual(["a", "b_2"]);
  });
});
