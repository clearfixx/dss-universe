import { describe, expect, it } from "vitest";

import {
  MAX_SOURCE_LENGTH,
  validateSourceMessage,
  validateTranslation,
} from "./icu";

function reasonOf(source: string, translation: string): string | null {
  const verdict = validateTranslation(source, translation);
  return verdict.ok ? null : verdict.reason;
}

describe("validateTranslation: accepted translations", () => {
  it.each([
    ["simple interpolation", "Привіт, {name}", "Вітаю, {name}!"],
    [
      "plural with different categories",
      "{n, plural, one {# file} other {# files}}",
      "{n, plural, one {# файл} few {# файли} many {# файлів} other {# файлів}}",
    ],
    [
      "select",
      "{role, select, admin {Admin} other {User}}",
      "{role, select, admin {Адмін} other {Користувач}}",
    ],
    [
      "selectordinal",
      "{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}",
      "{n, selectordinal, other {#-й}}",
    ],
    ["number formatting", "Всього {count, number}", "Усього {count, number}"],
    [
      "date formatting",
      "Оновлено {d, date, short}",
      "Оновлено {d, date, medium}",
    ],
    ["time formatting", "Час {t, time, short}", "Час {t, time, short}"],
    [
      "nested plural inside select",
      "{g, select, male {{n, plural, one {# new message} other {# new messages}}} other {{n, plural, one {# new} other {# new}}}}",
      "{g, select, male {{n, plural, one {# нове} other {# нових}}} other {{n, plural, one {# нове} other {# нових}}}}",
    ],
    [
      "escaped literal braces",
      "Use '{name}' here",
      "Використайте '{name}' тут",
    ],
    ["no arguments", "Зберегти", "Save"],
  ])("accepts %s", (_label, source, translation) => {
    expect(reasonOf(source, translation)).toBeNull();
  });
});

describe("validateTranslation: rejected translations", () => {
  it("rejects invalid ICU syntax in the translation", () => {
    expect(reasonOf("Привіт, {name}", "Привіт, {name")).toMatch(/invalid ICU/);
  });

  it("rejects a translation with a missing argument", () => {
    expect(reasonOf("Привіт, {name}", "Привіт")).toMatch(
      /missing argument "name"/,
    );
  });

  it("rejects a translation with an unexpected argument", () => {
    expect(reasonOf("Привіт", "Привіт, {name}")).toMatch(
      /unexpected argument "name"/,
    );
  });

  it("rejects an incompatible argument kind", () => {
    expect(reasonOf("Всього {count, number}", "Всього {count}")).toMatch(
      /must be number, found simple/,
    );
    expect(
      reasonOf("{n, plural, one {# a} other {# b}}", "{n, select, other {x}}"),
    ).toMatch(/must be plural, found select/);
  });

  it("rejects a plural translation that drops the other clause", () => {
    expect(
      reasonOf("{n, plural, one {# a} other {# b}}", "{n, plural, one {# a}}"),
    ).toMatch(/invalid ICU/);
  });

  it("rejects markup in the translation", () => {
    expect(reasonOf("Hello", "Привіт <b>світ</b>")).toMatch(/markup/);
  });

  it("rejects markup nested inside a plural option", () => {
    expect(
      reasonOf(
        "{n, plural, one {# item} other {# items}}",
        "{n, plural, one {# <i>пункт</i>} other {# пунктів}}",
      ),
    ).toMatch(/markup/);
  });

  it("rejects an argument used with two kinds in one message", () => {
    expect(reasonOf("{n} items", "{n} і {n, number}")).toMatch(/both/);
  });

  it("rejects an overlong translation", () => {
    expect(reasonOf("Hi", "x".repeat(2001))).toMatch(/too long/);
  });

  it("does not throw on hostile input", () => {
    expect(() => validateTranslation("Hi", "{")).not.toThrow();
    expect(() => validateTranslation("Hi", "}}}{{{")).not.toThrow();
  });
});

describe("validateTranslation: source problems", () => {
  it("rejects a translation when the source itself contains markup", () => {
    expect(reasonOf("<b>Hi</b>", "Привіт")).toMatch(/^source markup/);
  });

  it("rejects a translation when the source is invalid ICU", () => {
    expect(reasonOf("Привіт, {name", "Привіт")).toMatch(/^source invalid ICU/);
  });
});

describe("validateSourceMessage", () => {
  it("accepts valid system messages", () => {
    expect(validateSourceMessage("Привіт, {name}")).toEqual({ ok: true });
  });

  it("rejects invalid system messages", () => {
    expect(validateSourceMessage("Привіт, {name")).toMatchObject({ ok: false });
  });

  it("rejects markup in system messages", () => {
    expect(validateSourceMessage("<b>Hi</b>")).toMatchObject({ ok: false });
  });
});

describe("validateSourceMessage bounds", () => {
  it("rejects blank and whitespace-only sources", () => {
    expect(validateSourceMessage("")).toMatchObject({ ok: false });
    expect(validateSourceMessage("   \n\t")).toMatchObject({ ok: false });
  });

  it("rejects sources longer than the shared limit", () => {
    const tooLong = "а".repeat(MAX_SOURCE_LENGTH + 1);
    expect(validateSourceMessage(tooLong)).toMatchObject({ ok: false });
    expect(validateSourceMessage("а".repeat(MAX_SOURCE_LENGTH))).toEqual({
      ok: true,
    });
  });
});
