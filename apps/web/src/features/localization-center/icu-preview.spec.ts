import { describe, expect, it } from "vitest";

import { previewIcu, sampleValuesFor } from "./icu-preview";

describe("ICU preview", () => {
  it("builds sample values from the source arguments and their kinds", () => {
    expect(
      sampleValuesFor("{name} має {count, plural, one {# файл} other {# файлів}}"),
    ).toEqual({ name: "приклад", count: 3 });
  });

  it("uses the locale's own plural rules, not Ukrainian rules everywhere", () => {
    const message = "{n, plural, one {# file} other {# files}}";
    expect(previewIcu("en", message, { n: 1 })).toEqual({ ok: true, text: "1 file" });
    expect(previewIcu("en", message, { n: 3 })).toEqual({ ok: true, text: "3 files" });
  });

  it("applies Ukrainian few-plural form for the Ukrainian locale", () => {
    const message = "{n, plural, one {# файл} few {# файли} many {# файлів} other {# файлу}}";
    expect(previewIcu("uk", message, { n: 3 })).toEqual({ ok: true, text: "3 файли" });
    expect(previewIcu("uk", message, { n: 5 })).toEqual({ ok: true, text: "5 файлів" });
  });

  it("reports an invalid ICU message instead of throwing", () => {
    const result = previewIcu("uk", "{unclosed", {});
    expect(result.ok).toBe(false);
  });
});
