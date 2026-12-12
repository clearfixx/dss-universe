/**
 * LOC-03A: locale-aware formatting experiment with real next-intl translators.
 *
 * Question: which locale's rules format a message, and does that match the
 * language of the message text? The active interface locale is `en`, but a
 * missing English translation falls back to the Ukrainian text. The message
 * must be formatted with Ukrainian plural rules, not English ones.
 */
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";

const UK_PLURAL =
  "{count, plural, one {# запис} few {# записи} many {# записів} other {# запису}}";
const EN_PLURAL = "{count, plural, one {# item} other {# items}}";
const EN_ORDINAL =
  "{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}";
const NESTED =
  "{gender, select, female {{count, plural, one {She has # file} other {She has # files}}} other {{count, plural, one {They have # file} other {They have # files}}}}";
const NAMED =
  "{name} has {count, plural, one {# new message} other {# new messages}}";

function translator(locale: string, messages: Record<string, string>) {
  return createTranslator({ locale, messages, timeZone: "UTC" });
}

describe("LOC-03A: Ukrainian plural categories under the uk translator", () => {
  // CLDR uk: one, few, many, other. Expected category per value.
  const expected: Array<[number, string]> = [
    [0, "записів"],
    [1, "запис"],
    [2, "записи"],
    [3, "записи"],
    [5, "записів"],
    [11, "записів"],
    [21, "запис"],
    [22, "записи"],
    [25, "записів"],
  ];
  it.each(expected)("count %i uses the correct form", (count, word) => {
    const t = translator("uk", { count: UK_PLURAL });
    expect(t("count", { count })).toBe(`${count} ${word}`);
  });
});

describe("LOC-03A: English translator", () => {
  it("selects one/other for English plurals", () => {
    const t = translator("en", { count: EN_PLURAL });
    expect(t("count", { count: 1 })).toBe("1 item");
    expect(t("count", { count: 0 })).toBe("0 items");
    expect(t("count", { count: 5 })).toBe("5 items");
  });

  it("formats selectordinal with English ordinal rules", () => {
    const t = translator("en", { n: EN_ORDINAL });
    const cases: Array<[number, string]> = [
      [1, "1st"],
      [2, "2nd"],
      [3, "3rd"],
      [4, "4th"],
      [11, "11th"],
      [12, "12th"],
      [21, "21st"],
      [22, "22nd"],
      [23, "23rd"],
    ];
    for (const [n, text] of cases) {
      expect(t("n", { n })).toBe(text);
    }
  });

  it("formats nested plural inside select", () => {
    const t = translator("en", { nested: NESTED });
    expect(t("nested", { gender: "female", count: 1 })).toBe("She has 1 file");
    expect(t("nested", { gender: "other", count: 3 })).toBe(
      "They have 3 files",
    );
  });

  it("supports named arguments", () => {
    const t = translator("en", { named: NAMED });
    expect(t("named", { name: "Olena", count: 2 })).toBe(
      "Olena has 2 new messages",
    );
  });

  it("formats numbers and dates with the active locale and UTC", () => {
    const t = translator("en", {
      num: "{v, number}",
      date: "{d, date, long}",
    });
    expect(t("num", { v: 1234567.89 })).toBe(
      new Intl.NumberFormat("en").format(1234567.89),
    );
    const d = new Date("2026-12-11T00:00:00Z");
    expect(t("date", { d })).toBe(
      new Intl.DateTimeFormat("en", {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(d),
    );
  });
});

describe("LOC-03A: a Ukrainian fallback message under the English interface locale", () => {
  // The missing English translation falls back to the Ukrainian text.
  // Rendering it with the English translator selects the wrong category:
  // Ukrainian `few` (2) is not an English category, so it falls to `other`.
  it("is formatted with English rules when the translator is en (the defect)", () => {
    const naive = translator("en", { count: UK_PLURAL });
    // 2 is `few` in Ukrainian. Under en it resolves to `other`, which is
    // "запису", not the grammatically correct "записи".
    expect(naive("count", { count: 2 })).toBe("2 запису");
  });

  it("is formatted correctly when the message carries its own locale (the fix)", () => {
    // The active interface locale stays en, but the message is formatted
    // by the translator of its actual language, uk.
    const messageLocale = translator("uk", { count: UK_PLURAL });
    expect(messageLocale("count", { count: 2 })).toBe("2 записи");
    expect(messageLocale("count", { count: 5 })).toBe("5 записів");
  });
});
