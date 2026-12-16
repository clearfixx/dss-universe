import type { LanguageView } from "./localization-center-model";

/** Counts from the protected overview query (LOC-04G G3). */
export type OverviewCounts = {
  languageTotal: number;
  activeLanguageTotal: number;
  liveKeyTotal: number;
  retiredKeyTotal: number;
  systemKeyTotal: number;
  customKeyTotal: number;
};

export type LanguageProgress = {
  code: string;
  name: string;
  isActive: boolean;
  totalKeys: number;
  fresh: number;
  stale: number;
  missing: number;
  /** Effective coverage: FRESH translations over live keys. Null without keys. */
  effectivePercent: number | null;
};

export type OverviewSummary = {
  /** The source language is not a translation target and is never shown as untranslated. */
  sourceLanguage: { code: string; name: string } | null;
  progress: LanguageProgress[];
  /** Sums over active target languages only. */
  activeTargets: { languages: number; fresh: number; stale: number; missing: number; slots: number };
  /** Editorial coverage needs a review workflow the API does not have. */
  editorialCoverage: "UNAVAILABLE";
};

export function effectivePercent(fresh: number, totalKeys: number): number | null {
  if (totalKeys <= 0) return null;
  return Math.round((fresh * 100) / totalKeys);
}

/**
 * Derives the overview from real language coverage. It never invents a metric:
 * a language without keys gets no percentage, and no zero stands in for missing data.
 */
export function summarizeLanguages(languages: readonly LanguageView[]): OverviewSummary {
  const source = languages.find((language) => language.isPrimary) ?? null;
  const targets = languages.filter((language) => !language.isPrimary);

  const progress: LanguageProgress[] = targets.map((language) => ({
    code: language.code,
    name: language.name,
    isActive: language.isActive,
    totalKeys: language.coverage.totalKeys,
    fresh: language.coverage.fresh,
    stale: language.coverage.stale,
    missing: language.coverage.missing,
    effectivePercent: effectivePercent(language.coverage.fresh, language.coverage.totalKeys),
  }));

  const active = progress.filter((row) => row.isActive);
  const activeTargets = active.reduce(
    (sum, row) => ({
      languages: sum.languages + 1,
      fresh: sum.fresh + row.fresh,
      stale: sum.stale + row.stale,
      missing: sum.missing + row.missing,
      slots: sum.slots + row.totalKeys,
    }),
    { languages: 0, fresh: 0, stale: 0, missing: 0, slots: 0 },
  );

  return {
    sourceLanguage: source ? { code: source.code, name: source.name } : null,
    progress,
    activeTargets,
    editorialCoverage: "UNAVAILABLE",
  };
}
