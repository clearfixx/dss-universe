import { describe, expect, it } from "vitest";

import { normalizeLocaleCode, resolveLocale } from "./locales";

describe("normalizeLocaleCode", () => {
  it.each([
    ["uk", "uk"],
    [" EN-us ", "en-US"],
    ["en-us", "en-US"],
    ["DE", "de"],
  ])("canonicalizes %j to %s", (input, expected) => {
    expect(normalizeLocaleCode(input)).toBe(expected);
  });

  it.each([
    ["zh-hant-tw", "script subtag is not in the News contract"],
    ["sr-latn", "script subtag is not in the News contract"],
    ["en-12", "invalid region"],
    ["../etc", "not a language tag"],
    ["", "empty"],
    ["   ", "blank"],
    ["en-US-u-ca-gregory", "extension is not in the contract"],
    ["en_US", "underscore is not a BCP-47 separator"],
    ["x".repeat(40), "too long"],
  ])("rejects %j (%s)", (input) => {
    expect(normalizeLocaleCode(input)).toBeNull();
  });

  it("canonicalizes a three-letter alias the same as Intl does", () => {
    expect(normalizeLocaleCode("eng")).toBe("en");
  });

  it.each([null, undefined, 42, {}, ["uk"]])(
    "rejects non-string runtime value %j without throwing",
    (input) => {
      expect(() => normalizeLocaleCode(input)).not.toThrow();
      expect(normalizeLocaleCode(input)).toBeNull();
    },
  );
});

describe("resolveLocale", () => {
  it("returns an active locale in canonical form", () => {
    expect(resolveLocale("EN-us", ["uk", "en-US"])).toBe("en-US");
  });

  it("falls back to Ukrainian for a disabled or unknown locale", () => {
    expect(resolveLocale("de", ["uk", "en"])).toBe("uk");
  });

  it("falls back to Ukrainian for a missing or invalid cookie", () => {
    expect(resolveLocale(undefined, ["uk"])).toBe("uk");
    expect(resolveLocale(null, ["uk"])).toBe("uk");
    expect(resolveLocale("bad value!", ["uk", "en"])).toBe("uk");
    expect(resolveLocale({ evil: true }, ["uk"])).toBe("uk");
  });
});
