import "server-only";

import { cache } from "react";

import { callLocalizationAdmin } from "./localization-center-transport";
import {
  DELETION_PREVIEW_QUERY,
  HISTORY_PAGE_QUERY,
  HISTORY_QUERY,
  KEYS_QUERY,
  LANGUAGES_QUERY,
  OVERVIEW_QUERY,
} from "./localization-center-operations";
import type { OverviewCounts } from "./localization-overview-model";
import type {
  DeletionPreviewView,
  HistoryEntryView,
  HistoryPageView,
  KeyPageView,
  LanguageView,
  LocalizationOutcome,
} from "./localization-center-model";

/** Filters the key list sends to the API; paging is server-side only. */
export type KeyListFilter = {
  includeRetired?: boolean;
  locale?: string;
  namespace?: string;
  origin?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
};

/**
 * Per-request memoised reads. React cache() keeps one result per request and
 * never shares it between users or sessions, so administrative data cannot
 * leak across sessions through the server cache.
 */
export const loadLocalizationLanguages = cache(
  async (): Promise<LocalizationOutcome<LanguageView[]>> => {
    const result = await callLocalizationAdmin<{
      adminLocalizationLanguages: LanguageView[];
    }>(LANGUAGES_QUERY);
    if (!result.ok) return result;
    return { ok: true, data: result.data.adminLocalizationLanguages };
  },
);

export const loadLocalizationKeys = cache(
  async (filter: KeyListFilter): Promise<LocalizationOutcome<KeyPageView>> => {
    const result = await callLocalizationAdmin<{
      adminLocalizationKeys: KeyPageView;
    }>(KEYS_QUERY, { filter });
    if (!result.ok) return result;
    return { ok: true, data: result.data.adminLocalizationKeys };
  },
);

export const loadLanguageDeletionPreview = cache(
  async (code: string): Promise<LocalizationOutcome<DeletionPreviewView>> => {
    const result = await callLocalizationAdmin<{
      adminLocalizationLanguageDeletionPreview: DeletionPreviewView;
    }>(DELETION_PREVIEW_QUERY, { code });
    if (!result.ok) return result;
    return { ok: true, data: result.data.adminLocalizationLanguageDeletionPreview };
  },
);

export const loadTranslationHistory = cache(
  async (
    key: string,
    locale: string,
  ): Promise<LocalizationOutcome<HistoryEntryView[]>> => {
    const result = await callLocalizationAdmin<{
      localizationTranslationHistory: HistoryEntryView[];
    }>(HISTORY_QUERY, { key, locale });
    if (!result.ok) return result;
    return { ok: true, data: result.data.localizationTranslationHistory };
  },
);

export const loadLocalizationOverview = cache(
  async (): Promise<LocalizationOutcome<OverviewCounts>> => {
    const result = await callLocalizationAdmin<{
      adminLocalizationOverview: OverviewCounts;
    }>(OVERVIEW_QUERY);
    if (!result.ok) return result;
    return { ok: true, data: result.data.adminLocalizationOverview };
  },
);

export const loadHistoryPage = cache(
  async (filter: {
    keyCode?: string;
    languageCode?: string;
    action?: string;
    page?: number;
    pageSize?: number;
  }): Promise<LocalizationOutcome<HistoryPageView>> => {
    const result = await callLocalizationAdmin<{
      adminLocalizationHistory: HistoryPageView;
    }>(HISTORY_PAGE_QUERY, { filter });
    if (!result.ok) return result;
    return { ok: true, data: result.data.adminLocalizationHistory };
  },
);
