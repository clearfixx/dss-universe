import { describe, expect, it } from "vitest";

import type { LanguageView } from "./localization-center-model";
import { effectivePercent, summarizeLanguages } from "./localization-overview-model";

function language(overrides: Partial<LanguageView> & { code: string }): LanguageView {
  return {
    id: `id-${overrides.code}`,
    generationId: `gen-${overrides.code}`,
    name: overrides.code,
    isActive: false,
    isPrimary: false,
    version: 1,
    updatedAt: "2026-12-16T00:00:00.000Z",
    coverage: { totalKeys: 10, fresh: 0, stale: 0, missing: 10 },
    ...overrides,
  };
}

describe("localization overview model", () => {
  it("treats the Ukrainian source as the source, not an untranslated target", () => {
    const summary = summarizeLanguages([
      language({ code: "uk", isPrimary: true, isActive: true, coverage: { totalKeys: 10, fresh: 0, stale: 0, missing: 0 } }),
      language({ code: "en", isActive: true, coverage: { totalKeys: 10, fresh: 4, stale: 1, missing: 5 } }),
    ]);
    expect(summary.sourceLanguage).toEqual({ code: "uk", name: "uk" });
    expect(summary.progress.map((row) => row.code)).toEqual(["en"]);
  });

  it("sums only active target languages", () => {
    const summary = summarizeLanguages([
      language({ code: "uk", isPrimary: true, isActive: true }),
      language({ code: "en", isActive: true, coverage: { totalKeys: 10, fresh: 4, stale: 1, missing: 5 } }),
      language({ code: "de", isActive: false, coverage: { totalKeys: 10, fresh: 9, stale: 0, missing: 1 } }),
    ]);
    expect(summary.activeTargets).toEqual({ languages: 1, fresh: 4, stale: 1, missing: 5, slots: 10 });
  });

  it("reports editorial coverage as unavailable rather than zero", () => {
    expect(summarizeLanguages([]).editorialCoverage).toBe("UNAVAILABLE");
  });

  it("gives no percentage for a language without keys", () => {
    const summary = summarizeLanguages([
      language({ code: "fr", coverage: { totalKeys: 0, fresh: 0, stale: 0, missing: 0 } }),
    ]);
    expect(summary.progress[0]?.effectivePercent).toBeNull();
  });

  it("rounds effective coverage to a whole percentage", () => {
    expect(effectivePercent(1, 3)).toBe(33);
    expect(effectivePercent(2, 3)).toBe(67);
    expect(effectivePercent(3, 3)).toBe(100);
    expect(effectivePercent(0, 0)).toBeNull();
  });
});
