/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/site-settings-model.ts
 *
 * 🎯 Purpose:
 * Draft shape, defaults, limits and validation of the Command Deck
 * Settings page (groups: Загальні, Безпека, Реєстрація, Системна пошта, …).
 *
 * ⚠️ Important:
 * No backend for site settings exists yet: the page works on a local draft
 * only. The maintenance switch stays disabled until the API is connected.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const SETTINGS_GROUPS = [
  { id: "general", label: "Загальні" },
  { id: "security", label: "Безпека" },
  { id: "registration", label: "Реєстрація" },
  { id: "mail", label: "Системна пошта" },
  { id: "localization", label: "Локалізація" },
  { id: "integrations", label: "Інтеграції" },
] as const;

export type SettingsGroupId = (typeof SETTINGS_GROUPS)[number]["id"];

export const SITE_SETTINGS_LIMITS = {
  siteName: 60,
  description: 160,
  keywords: 255,
  ogTitle: 70,
  ogDescription: 200,
  ogSiteName: 60,
  googleVerification: 100,
  maintenanceReason: 500,
} as const;

export type OgType = "website" | "article";
export type TwitterCardType = "summary" | "summary_large_image";
export type SiteLanguage = "uk" | "en";

export type SiteSettingsDraft = {
  siteName: string;
  description: string;
  /** Raw comma-separated input; parsed by `parseKeywords`. */
  keywords: string;
  og: {
    title: string;
    description: string;
    imageUrl: string;
    type: OgType;
    siteName: string;
    twitterCard: TwitterCardType;
  };
  seo: {
    canonicalUrl: string;
    language: SiteLanguage;
    robotsIndex: boolean;
    robotsFollow: boolean;
    sitemap: boolean;
    googleVerification: string;
  };
  maintenance: {
    /** Main switch. Inactive until the backend is connected. */
    enabled: boolean;
    /** true: switch on automatically at `scheduledAt`; false: manual only. */
    automatic: boolean;
    /** Local `datetime-local` value, e.g. "2026-12-10T02:00". */
    scheduledAt: string;
    reason: string;
  };
};

export type SiteSettingsErrors = Partial<Record<string, string>>;

export function defaultSiteSettings(): SiteSettingsDraft {
  return {
    siteName: "DSS Universe",
    description: "",
    keywords: "",
    og: {
      title: "",
      description: "",
      imageUrl: "",
      type: "website",
      siteName: "DSS Universe",
      twitterCard: "summary_large_image",
    },
    seo: {
      canonicalUrl: "",
      language: "uk",
      robotsIndex: true,
      robotsFollow: true,
      sitemap: true,
      googleVerification: "",
    },
    maintenance: {
      enabled: false,
      automatic: false,
      scheduledAt: "",
      reason: "",
    },
  };
}

/** Splits comma-separated keywords, trims them and drops duplicates. */
export function parseKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const keyword = part.trim();
    const key = keyword.toLowerCase();
    if (keyword && !seen.has(key)) {
      seen.add(key);
      result.push(keyword);
    }
  }
  return result;
}

function isHttpUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function tooLong(value: string, max: number): string | undefined {
  return value.length > max ? `Максимум ${max} символів` : undefined;
}

export function validateSiteSettings(
  draft: SiteSettingsDraft,
): SiteSettingsErrors {
  const errors: SiteSettingsErrors = {};
  const { siteName, description, keywords, og, seo, maintenance } = draft;

  if (!siteName.trim()) {
    errors.siteName = "Назва сайту обов’язкова";
  } else {
    errors.siteName = tooLong(siteName, SITE_SETTINGS_LIMITS.siteName);
  }
  errors.description = tooLong(description, SITE_SETTINGS_LIMITS.description);
  errors.keywords = tooLong(keywords, SITE_SETTINGS_LIMITS.keywords);

  errors.ogTitle = tooLong(og.title, SITE_SETTINGS_LIMITS.ogTitle);
  errors.ogDescription = tooLong(
    og.description,
    SITE_SETTINGS_LIMITS.ogDescription,
  );
  errors.ogSiteName = tooLong(og.siteName, SITE_SETTINGS_LIMITS.ogSiteName);
  errors.ogImageUrl = isHttpUrl(og.imageUrl)
    ? undefined
    : "Вкажіть повну адресу з http:// або https://";

  errors.canonicalUrl = isHttpUrl(seo.canonicalUrl)
    ? undefined
    : "Вкажіть повну адресу з http:// або https://";
  errors.googleVerification = tooLong(
    seo.googleVerification,
    SITE_SETTINGS_LIMITS.googleVerification,
  );

  errors.reason = tooLong(
    maintenance.reason,
    SITE_SETTINGS_LIMITS.maintenanceReason,
  );
  if (maintenance.automatic) {
    if (!maintenance.scheduledAt) {
      errors.scheduledAt = "Вкажіть дату і час автоматичного увімкнення";
    } else if (Number.isNaN(Date.parse(maintenance.scheduledAt))) {
      errors.scheduledAt = "Некоректна дата або час";
    }
  }

  for (const key of Object.keys(errors)) {
    if (!errors[key]) delete errors[key];
  }
  return errors;
}
