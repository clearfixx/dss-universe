import { describe, expect, it } from "vitest";

import { KEYS, LANGUAGES } from "./fixtures";
import { localizationCenterMetadata } from "./metadata";
import {
  activationDecision,
  analyzeIcu,
  coverageOf,
  DEFAULT_FILTER,
  filterKeys,
  missingArguments,
  pageOf,
  pluralCategoryUk,
  previewMessage,
  saveDecision,
  SCENARIO_IDS,
  setupFor,
  sourceEditable,
  translationStatus,
  validateKeyName,
  validateLanguageCode,
} from "./model";

describe("ICU analysis (prototype mirror of the production rules)", () => {
  it("accepts plain arguments and plural/select with an other branch", () => {
    expect(analyzeIcu("Всього {total}")).toEqual({ ok: true, args: ["total"] });
    expect(
      analyzeIcu("{count, plural, one {# матеріал} other {# матеріалів}}"),
    ).toEqual({ ok: true, args: ["count"] });
    expect(
      analyzeIcu("Роль: {role, select, admin {Адміністратор} other {Учасник}}"),
    ).toEqual({ ok: true, args: ["role"] });
  });

  it("rejects unbalanced braces and a plural form without other", () => {
    expect(
      analyzeIcu("{count, plural, one {# article} other {# articles}").ok,
    ).toBe(false);
    expect(analyzeIcu("текст}").ok).toBe(false);
    expect(analyzeIcu("{count, plural, one {# article}}")).toEqual({
      ok: false,
      error: expect.stringContaining("other"),
    });
  });

  it("reports arguments required by the source but missing in the translation", () => {
    expect(missingArguments("Всього {total}", "Total")).toEqual(["total"]);
    expect(missingArguments("Всього {total}", "Total {total}")).toEqual([]);
  });
});

describe("Ukrainian plural rules and preview", () => {
  it.each([
    [1, "one"],
    [21, "one"],
    [11, "many"],
    [2, "few"],
    [24, "few"],
    [12, "many"],
    [5, "many"],
    [0, "many"],
  ])("categorises %i as %s", (n, category) => {
    expect(pluralCategoryUk(n)).toBe(category);
  });

  it("chooses the Ukrainian branch and substitutes the number", () => {
    const text =
      "{count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}";
    expect(previewMessage(text, { count: 1 })).toBe("1 матеріал");
    expect(previewMessage(text, { count: 3 })).toBe("3 матеріали");
    expect(previewMessage(text, { count: 11 })).toBe("11 матеріалів");
  });

  it("uses the English rule for en and keeps unknown names visible", () => {
    const text = "{count, plural, one {# article} other {# articles}}";
    expect(previewMessage(text, { count: 1 }, "en")).toBe("1 article");
    expect(previewMessage(text, { count: 3 }, "en")).toBe("3 articles");
    expect(previewMessage("Hi {name}", {})).toBe("Hi {name}");
  });
});

describe("freshness, filters and coverage", () => {
  const nav = KEYS.find((key) => key.key === "nav.news")!;
  it("marks a translation made against an older source as stale", () => {
    expect(translationStatus(nav, "en")).toBe("STALE");
    expect(translationStatus(nav, "de")).toBe("MISSING");
    expect(
      translationStatus(
        KEYS.find((key) => key.key === "auth.login.submit")!,
        "en",
      ),
    ).toBe("FRESH");
  });

  it("filters by origin, status, namespace and search, hides retired keys by default", () => {
    const stale = filterKeys(KEYS, {
      ...DEFAULT_FILTER,
      locale: "en",
      status: "STALE",
    });
    expect(stale.map((key) => key.key)).toEqual(
      expect.arrayContaining(["nav.news"]),
    );
    expect(
      filterKeys(KEYS, { ...DEFAULT_FILTER, origin: "CUSTOM" }).every(
        (key) => key.origin === "CUSTOM",
      ),
    ).toBe(true);
    expect(
      filterKeys(KEYS, { ...DEFAULT_FILTER, namespace: "news" }).every(
        (key) => key.namespace === "news",
      ),
    ).toBe(true);
    expect(
      filterKeys(KEYS, { ...DEFAULT_FILTER, search: "вхід" }).map(
        (key) => key.key,
      ),
    ).toContain("auth.login.title");
    expect(filterKeys(KEYS, DEFAULT_FILTER).some((key) => key.retiredAt)).toBe(
      false,
    );
    expect(
      filterKeys(KEYS, { ...DEFAULT_FILTER, includeRetired: true }).some(
        (key) => key.retiredAt,
      ),
    ).toBe(true);
  });

  it("pages results and clamps the page number", () => {
    const page = pageOf(KEYS, 999, 8);
    expect(page.page).toBe(page.pages);
    expect(page.items.length).toBeLessThanOrEqual(8);
  });

  it("computes coverage over live keys only", () => {
    const en = coverageOf(KEYS, "en");
    expect(en.total).toBe(KEYS.filter((key) => !key.retiredAt).length);
    expect(en.fresh + en.stale + en.missing).toBe(en.total);
  });

  it("treats the primary uk as the source: effective coverage is complete without overrides", () => {
    const uk = coverageOf(KEYS, "uk");
    const live = KEYS.filter((key) => !key.retiredAt).length;
    expect(uk.isSource).toBe(true);
    expect(uk.effective).toBe(live);
    expect(uk.effectivePercent).toBe(100);
    expect(uk.missing).toBe(0);
  });

  it("separates effective (published) from editorial coverage for non-primary locales", () => {
    const en = coverageOf(KEYS, "en");
    expect(en.isSource).toBe(false);
    expect(en.effective).toBe(en.fresh);
    expect(en.effectivePercent).toBe(en.percent);
  });
});

describe("languages and keys", () => {
  const uk = LANGUAGES.find((language) => language.code === "uk")!;
  const en = LANGUAGES.find((language) => language.code === "en")!;

  it("never deactivates the primary language and never activates a non-Ukrainian one", () => {
    expect(activationDecision(uk, false)).toEqual({
      allowed: false,
      reason: "PRIMARY",
    });
    expect(activationDecision(en, true)).toEqual({
      allowed: false,
      reason: "NON_UK_BLOCKED",
    });
    expect(activationDecision(en, false)).toEqual({
      allowed: false,
      reason: "ALREADY_ACTIVE",
    });
  });

  it("validates BCP-47-like codes and duplicates case-insensitively", () => {
    expect(validateLanguageCode("en-US", LANGUAGES)).toBeNull();
    expect(validateLanguageCode("EN", LANGUAGES)).toBe(
      "Мова з таким кодом уже існує.",
    );
    expect(validateLanguageCode("english!", LANGUAGES)).not.toBeNull();
  });

  it("requires dotted lowercase names without hyphens", () => {
    expect(validateKeyName("news.new-title", KEYS)).not.toBeNull();
    expect(validateKeyName("auth.login.submit", KEYS)).toContain("вже існує");
    expect(validateKeyName("news.fresh", KEYS)).toBeNull();
  });

  it("allows source edits only for live CUSTOM keys", () => {
    expect(
      sourceEditable(KEYS.find((key) => key.key === "auth.login.submit")!),
    ).toBe(false);
    expect(sourceEditable(KEYS.find((key) => key.key === "news.role")!)).toBe(
      true,
    );
    expect(
      sourceEditable(KEYS.find((key) => key.key === "legacy.banner.text")!),
    ).toBe(false);
  });
});

describe("optimistic concurrency proposal", () => {
  it("rejects a save made against an older revision and keeps the user draft", () => {
    expect(saveDecision(7, 8, "Sign in now", "Sign in", true)).toEqual({
      ok: false,
      reason: "CONFLICT",
    });
  });

  it("accepts a valid change on the loaded revision and refuses invalid or unchanged input", () => {
    expect(saveDecision(7, 7, "Sign in now", "Sign in", true)).toEqual({
      ok: true,
    });
    expect(saveDecision(7, 7, "{broken", "Sign in", false)).toEqual({
      ok: false,
      reason: "INVALID",
    });
    expect(saveDecision(7, 7, "Sign in", "Sign in", true)).toEqual({
      ok: false,
      reason: "NO_CHANGE",
    });
  });
});

describe("scenarios", () => {
  it("declares exactly the scenarios the screen implements", () => {
    expect(SCENARIO_IDS.slice().sort()).toEqual(
      localizationCenterMetadata.scenarios.map((s) => s.id).sort(),
    );
  });

  it("falls back to the overview for an unknown scenario", () => {
    expect(setupFor("does-not-exist").tab).toBe("overview");
  });

  it("covers the required prototype scenarios", () => {
    for (const id of [
      "overview",
      "languages",
      "language-create-inactive",
      "language-deactivate-uk-blocked",
      "language-dependencies",
      "language-activate-non-uk-blocked",
      "translations-workspace",
      "translations-search-filter",
      "translation-edit",
      "icu-plural-edit",
      "icu-invalid",
      "translation-missing",
      "translation-stale",
      "edit-conflict",
      "custom-key-create",
      "retired-system-key",
      "change-history",
      "unsaved-changes",
      "loading",
      "empty",
      "error",
      "access-denied",
    ]) {
      expect(SCENARIO_IDS).toContain(id);
    }
  });
});
