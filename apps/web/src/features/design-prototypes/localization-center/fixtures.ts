/**
 * Localization Center prototype fixtures. Local, deterministic, shaped like the
 * registry API (LOCALIZATION_REGISTRY_API.md). Nothing here is written to any
 * database; these values exist only to demonstrate the screen.
 */
import type {
  HistoryEntry,
  KeyRecord,
  LanguageRecord,
  TranslationRecord,
} from "./model";

const T = (
  value: string,
  sourceVersion: number,
  updatedBy = "Андрій К.",
  updatedAt = "2026-12-10T18:20:00+02:00",
): TranslationRecord => ({
  value,
  sourceVersion,
  updatedBy,
  updatedAt,
});

export const LANGUAGES: readonly LanguageRecord[] = [
  {
    code: "uk",
    name: "Українська",
    isActive: true,
    isPrimary: true,
    createdAt: "2026-10-01",
    updatedAt: "2026-10-01",
  },
  {
    code: "en",
    name: "English",
    isActive: false,
    isPrimary: false,
    createdAt: "2026-11-20",
    updatedAt: "2026-12-09",
  },
  {
    code: "de",
    name: "Deutsch",
    isActive: false,
    isPrimary: false,
    createdAt: "2026-12-08",
    updatedAt: "2026-12-08",
  },
];

const SYSTEM_KEYS: readonly KeyRecord[] = [
  key(
    "auth.login.submit",
    "SYSTEM",
    "Увійти",
    2,
    "Кнопка відправлення форми входу.",
    {
      en: T("Sign in", 2),
      de: T("Anmelden", 1),
    },
  ),
  key("auth.login.title", "SYSTEM", "Вхід", 1, "Заголовок сторінки входу.", {
    en: T("Sign in", 1),
  }),
  key(
    "auth.register.submit",
    "SYSTEM",
    "Створити акаунт",
    1,
    "Кнопка реєстрації.",
    {},
  ),
  key(
    "auth.password.reset",
    "SYSTEM",
    "Скинути пароль",
    1,
    "Посилання на відновлення пароля.",
    { en: T("Reset password", 1) },
  ),
  key("nav.news", "SYSTEM", "Новини", 4, "Пункт головного меню.", {
    en: T("News", 3),
  }),
  key("nav.community", "SYSTEM", "Спільнота", 2, "Пункт головного меню.", {
    en: T("Community", 2),
  }),
  key("nav.profile", "SYSTEM", "Профіль", 1, "Пункт меню користувача.", {}),
  key(
    "nav.settings",
    "SYSTEM",
    "Налаштування",
    1,
    "Пункт меню користувача.",
    {},
  ),
  key(
    "nav.admin",
    "SYSTEM",
    "Адміністрування",
    1,
    "Пункт меню для адміністраторів.",
    {},
  ),
  key(
    "locale.switcher.label",
    "SYSTEM",
    "Мова інтерфейсу",
    1,
    "Підпис перемикача мов.",
    { en: T("Interface language", 1), de: T("Oberflächensprache", 1) },
  ),
  key(
    "locale.default.badge",
    "SYSTEM",
    "Основна",
    1,
    "Позначка основної мови у списку.",
    { en: T("Primary", 1) },
  ),
  key("common.save", "SYSTEM", "Зберегти", 1, "Кнопка збереження.", {
    en: T("Save", 1),
    de: T("Speichern", 1),
  }),
  key("common.cancel", "SYSTEM", "Скасувати", 1, "Кнопка скасування.", {
    en: T("Cancel", 1),
  }),
  key("common.delete", "SYSTEM", "Видалити", 1, "Кнопка видалення.", {}),
  key("common.search", "SYSTEM", "Пошук", 1, "Підпис поля пошуку.", {
    en: T("Search", 1),
  }),
  key(
    "common.loading",
    "SYSTEM",
    "Завантаження…",
    1,
    "Текст стану завантаження.",
    {},
  ),
  key(
    "errors.network",
    "SYSTEM",
    "Немає з'єднання з сервером",
    2,
    "Повідомлення про помилку мережі.",
    { en: T("No connection to the server", 1) },
  ),
  key(
    "forum.replies",
    "SYSTEM",
    "{count, plural, one {# відповідь} few {# відповіді} many {# відповідей} other {# відповіді}}",
    1,
    "Лічильник відповідей у темі.",
    {
      en: T("{count, plural, one {# reply} other {# replies}}", 1),
    },
  ),
  key(
    "legacy.banner.text",
    "SYSTEM",
    "Цей розділ переноситься до нової версії.",
    3,
    "Застарілий банер.",
    {},
    "2026-11-30T09:00:00+02:00",
  ),
];

const CUSTOM_KEYS: readonly KeyRecord[] = [
  key(
    "news.role",
    "CUSTOM",
    "Роль: {role, select, admin {Адміністратор} other {Учасник}}",
    2,
    "Підпис ролі автора в картці новини.",
    {
      en: T(
        "Role: {role, select, admin {Administrator} other {Member}}",
        2,
        "Олена М.",
      ),
    },
  ),
  key(
    "news.total",
    "CUSTOM",
    "Всього {total}",
    1,
    "Сума у зведенні редакції.",
    { en: T("Total {total}", 1) },
  ),
  key(
    "news.count",
    "CUSTOM",
    "{count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}",
    3,
    "Кількість матеріалів у списку.",
    {
      en: T("{count, plural, one {# article} other {# articles}}", 2),
    },
  ),
  key(
    "news.empty",
    "CUSTOM",
    "Матеріалів ще немає",
    1,
    "Порожній стан списку.",
    {},
  ),
  key(
    "news.publish.hint",
    "CUSTOM",
    "Публікація стане видимою після перевірки",
    1,
    "Підказка під кнопкою публікації.",
    {},
  ),
  key("news.author.byline", "CUSTOM", "Автор: {name}", 1, "Рядок автора.", {
    en: T("By {name}", 1),
  }),
  key(
    "news.reading.time",
    "CUSTOM",
    "Читання: {minutes} хв",
    1,
    "Час читання.",
    { en: T("Reading time: {minutes} min", 1) },
  ),
  key(
    "news.draft.saved",
    "CUSTOM",
    "Чернетку збережено о {time}",
    1,
    "Статус автозбереження.",
    {},
  ),
];

export const KEYS: readonly KeyRecord[] = [...SYSTEM_KEYS, ...CUSTOM_KEYS];

export const CATALOG_VERSION = 412;

export const HISTORY: readonly HistoryEntry[] = [
  {
    id: "h-1",
    createdAt: "2026-12-10 18:20",
    actor: "Андрій К.",
    keyCode: "auth.login.submit",
    languageCode: "en",
    action: "SAVE",
    previousValue: "Log in",
    newValue: "Sign in",
    result: "SUCCESS",
  },
  {
    id: "h-2",
    createdAt: "2026-12-10 17:05",
    actor: "Андрій К.",
    keyCode: "news.count",
    languageCode: "en",
    action: "UPDATE_SOURCE",
    previousValue: "{count} articles",
    newValue: "{count, plural, one {# article} other {# articles}}",
    result: "SUCCESS",
  },
  {
    id: "h-3",
    createdAt: "2026-12-10 16:41",
    actor: "Олена М.",
    keyCode: "news.role",
    languageCode: "en",
    action: "SAVE",
    previousValue: null,
    newValue: "Role: {role, select, admin {Administrator} other {Member}}",
    result: "SUCCESS",
  },
  {
    id: "h-4",
    createdAt: "2026-12-09 22:10",
    actor: "Андрій К.",
    keyCode: "nav.news",
    languageCode: "en",
    action: "REMOVE",
    previousValue: "News",
    newValue: null,
    result: "SUCCESS",
  },
  {
    id: "h-5",
    createdAt: "2026-12-09 21:52",
    actor: "Олена М.",
    keyCode: "news.total",
    languageCode: "de",
    action: "SAVE",
    previousValue: "Gesamt {total}",
    newValue: "Summe {total}",
    result: "CONFLICT",
  },
  {
    id: "h-6",
    createdAt: "2026-12-09 12:03",
    actor: "Невідомий адміністратор",
    keyCode: "localization.languages",
    languageCode: "uk",
    action: "DENIED",
    previousValue: null,
    newValue: null,
    result: "DENIED",
  },
  {
    id: "h-7",
    createdAt: "2026-12-08 15:30",
    actor: "Андрій К.",
    keyCode: "-",
    languageCode: "de",
    action: "CREATE_KEY",
    previousValue: null,
    newValue: "Мова створена неактивною",
    result: "SUCCESS",
  },
];

function key(
  name: string,
  origin: "SYSTEM" | "CUSTOM",
  sourceUk: string,
  sourceVersion: number,
  context: string | null,
  translations: Readonly<Record<string, TranslationRecord>>,
  retiredAt: string | null = null,
): KeyRecord {
  return {
    key: name,
    namespace: name.split(".")[0]!,
    origin,
    sourceUk,
    sourceVersion,
    context,
    retiredAt,
    updatedAt: "2026-12-10T18:20:00+02:00",
    revision: 7,
    translations,
  };
}

/**
 * Demo usage locations shown in the editor. Prototype data only: the registry does not expose usages yet.
 */
export const USAGE_DEMO: Readonly<Record<string, readonly string[]>> = {
  "auth.login.submit": ["components/auth/LoginForm.tsx"],
  "auth.login.title": ["app/(auth)/login/page.tsx"],
  "nav.news": ["components/Header/Navigation.tsx", "layouts/Sidebar.tsx"],
  "nav.community": ["components/Header/Navigation.tsx"],
  "news.count": ["features/news/NewsList.tsx"],
  "news.role": ["features/news/NewsCard.tsx"],
};

export const ACTIVITY_PERIODS = [7, 14, 30] as const;

export type ActivityDay = Readonly<{
  label: string;
  manual: number;
  review: number;
}>;

/**
 * Deterministic demo series for the activity chart. Prototype data only, labelled as demo in the UI.
 * AI translation is not connected, so no AI series is produced.
 */
export function activityDemo(days: number): ActivityDay[] {
  const out: ActivityDay[] = [];
  for (let index = 0; index < days; index += 1) {
    const seed = (index * 37 + days * 11) % 97;
    out.push({
      label: String(index + 1),
      manual: 40 + ((seed * 7) % 160),
      review: 10 + ((seed * 5) % 60),
    });
  }
  return out;
}
