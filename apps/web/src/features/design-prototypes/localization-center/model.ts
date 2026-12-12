/**
 * Localization Center prototype: pure rules shared by the screen and its unit tests.
 * No I/O. Every rule mirrors the contract documented in
 * docs/development/LOCALIZATION_REGISTRY_API.md and LOCALIZATION_CATALOG_CONTRACT.md.
 */

export type TranslationStatus = "FRESH" | "STALE" | "MISSING";
export type KeyOrigin = "SYSTEM" | "CUSTOM";
export type LocaleCode = string;

export type LanguageRecord = Readonly<{
  code: LocaleCode;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}>;

export type TranslationRecord = Readonly<{
  value: string;
  sourceVersion: number;
  updatedBy: string;
  updatedAt: string;
}>;

export type KeyRecord = Readonly<{
  key: string;
  namespace: string;
  origin: KeyOrigin;
  sourceUk: string;
  sourceVersion: number;
  context: string | null;
  retiredAt: string | null;
  updatedAt: string;
  /** Revision the editor loaded; a write against an older revision is a conflict. */
  revision: number;
  translations: Readonly<Record<LocaleCode, TranslationRecord | undefined>>;
}>;

export type HistoryEntry = Readonly<{
  id: string;
  createdAt: string;
  actor: string;
  keyCode: string;
  languageCode: string;
  action: "SAVE" | "REMOVE" | "CREATE_KEY" | "UPDATE_SOURCE" | "DENIED";
  previousValue: string | null;
  newValue: string | null;
  result: "SUCCESS" | "DENIED" | "CONFLICT";
}>;

export const PRIMARY_LOCALE: LocaleCode = "uk";
export const PAGE_SIZE = 8;

/* ------------------------------------------------------------------ ICU */

export type IcuResult = Readonly<
  { ok: true; args: readonly string[] } | { ok: false; error: string }
>;

/**
 * Prototype-level ICU check: balanced braces, argument names, and the
 * plural/select forms with an `other` branch. The production validator is
 * `validateTranslation` in @dss/localization; this file only simulates its
 * messages for the screen.
 */
export function analyzeIcu(text: string): IcuResult {
  let depth = 0;
  for (const char of text) {
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (depth < 0) return { ok: false, error: "Зайва закриваюча дужка «}»." };
  }
  if (depth !== 0)
    return { ok: false, error: "Незакрита дужка «{». Перевірте аргументи." };
  const args = new Set<string>();
  const argPattern =
    /\{\s*([A-Za-z_][\w]*)\s*(?:,\s*(plural|select)\s*,([^{}]*(?:\{[^{}]*\}[^{}]*)*))?\}/g;
  for (const match of text.matchAll(argPattern)) {
    args.add(match[1]!);
    if (match[2]) {
      const body = match[3] ?? "";
      if (!/\bother\s*\{/.test(body))
        return {
          ok: false,
          error: `Форма «${match[2]}» для «${match[1]}» потребує гілки other.`,
        };
    }
  }
  // Any brace group that is not a plain name or a plural/select form is invalid.
  const stripped = text.replace(argPattern, "");
  if (stripped.includes("{") || stripped.includes("}"))
    return { ok: false, error: "Некоректна конструкція у фігурних дужках." };
  return { ok: true, args: [...args].sort() };
}

/** Variables required by the source text but absent from the translation. */
export function missingArguments(
  source: string,
  translation: string,
): string[] {
  const required = analyzeIcu(source);
  const actual = analyzeIcu(translation);
  if (!required.ok || !actual.ok) return [];
  return required.args.filter((name) => !actual.args.includes(name));
}

/** Ukrainian CLDR plural category for an integer. */
export function pluralCategoryUk(n: number): "one" | "few" | "many" {
  const abs = Math.abs(n);
  if (abs % 10 === 1 && abs % 100 !== 11) return "one";
  if (abs % 10 >= 2 && abs % 10 <= 4 && !(abs % 100 >= 12 && abs % 100 <= 14))
    return "few";
  return "many";
}

/** Index of the brace that closes the one opened at `open`, or -1. */
function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** Branches of a plural/select body: `one {...} other {...}`, balanced. */
function parseBranches(body: string): Map<string, string> {
  const branches = new Map<string, string>();
  let index = 0;
  while (index < body.length) {
    const brace = body.indexOf("{", index);
    if (brace < 0) break;
    const label = body.slice(index, brace).trim();
    const close = closingBrace(body, brace);
    if (close < 0) break;
    if (label) branches.set(label, body.slice(brace + 1, close));
    index = close + 1;
  }
  return branches;
}

function renderBlock(
  inner: string,
  values: Readonly<Record<string, number | string>>,
  locale: LocaleCode,
): string {
  const match = /^\s*(\w+)\s*(?:,\s*(plural|select)\s*,([\s\S]*))?$/.exec(
    inner,
  );
  if (!match) return `{${inner}}`;
  const name = match[1]!;
  if (!match[2])
    return values[name] !== undefined ? String(values[name]) : `{${name}}`;
  const branches = parseBranches(match[3] ?? "");
  if (match[2] === "select") {
    const chosen =
      branches.get(String(values[name])) ?? branches.get("other") ?? "";
    return previewMessage(chosen, values, locale);
  }
  const n = Number(values[name]);
  if (Number.isNaN(n)) return `{${name}}`;
  const category =
    locale === "en" ? (n === 1 ? "one" : "other") : pluralCategoryUk(n);
  const chosen =
    branches.get(`=${n}`) ??
    branches.get(category) ??
    branches.get("other") ??
    "";
  return previewMessage(chosen.replace(/#/g, String(n)), values, locale);
}

/**
 * Preview of a message for the editor: plural and select blocks are chosen with
 * the locale rules (Ukrainian CLDR for uk), `#` is the number, and an argument
 * without a sample value stays visible as `{name}`.
 */
export function previewMessage(
  text: string,
  values: Readonly<Record<string, number | string>>,
  locale: LocaleCode = "uk",
): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf("{", index);
    if (open < 0) {
      out += text.slice(index);
      break;
    }
    const close = closingBrace(text, open);
    if (close < 0) {
      out += text.slice(index);
      break;
    }
    out +=
      text.slice(index, open) +
      renderBlock(text.slice(open + 1, close), values, locale);
    index = close + 1;
  }
  return out;
}

/* --------------------------------------------------------- freshness */

export function translationStatus(
  key: KeyRecord,
  locale: LocaleCode,
): TranslationStatus {
  const translation = key.translations[locale];
  if (!translation) return "MISSING";
  return translation.sourceVersion === key.sourceVersion ? "FRESH" : "STALE";
}

/* -------------------------------------------------------------- filters */

export type TranslationFilter = Readonly<{
  locale: LocaleCode;
  search: string;
  namespace: string | "ALL";
  origin: KeyOrigin | "ALL";
  status: TranslationStatus | "ALL";
  includeRetired: boolean;
}>;

export const DEFAULT_FILTER: TranslationFilter = {
  locale: "en",
  search: "",
  namespace: "ALL",
  origin: "ALL",
  status: "ALL",
  includeRetired: false,
};

export function filterKeys(
  keys: readonly KeyRecord[],
  filter: TranslationFilter,
): KeyRecord[] {
  const term = filter.search.trim().toLowerCase();
  return keys.filter((key) => {
    if (!filter.includeRetired && key.retiredAt) return false;
    if (filter.namespace !== "ALL" && key.namespace !== filter.namespace)
      return false;
    if (filter.origin !== "ALL" && key.origin !== filter.origin) return false;
    if (
      filter.status !== "ALL" &&
      translationStatus(key, filter.locale) !== filter.status
    )
      return false;
    if (!term) return true;
    const haystack = [
      key.key,
      key.sourceUk,
      ...Object.values(key.translations).map((t) => t?.value ?? ""),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(term);
  });
}

export function pageOf<T>(
  items: readonly T[],
  page: number,
  size = PAGE_SIZE,
): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(page, 1), pages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pages,
  };
}

/* ------------------------------------------------------------ languages */

export type LanguageCoverage = Readonly<{
  code: LocaleCode;
  /** The primary language is the source: its served text is sourceUk, so no translation work is needed. */
  isSource: boolean;
  total: number;
  /** Editorial state: fresh overrides. For the source language every live key counts as fresh. */
  fresh: number;
  stale: number;
  missing: number;
  /** Editorial share: fresh / total. */
  percent: number;
  /** Effective state: keys the public catalog serves for this locale. */
  effective: number;
  effectivePercent: number;
}>;

export function coverageOf(
  keys: readonly KeyRecord[],
  locale: LocaleCode,
): LanguageCoverage {
  const live = keys.filter((key) => !key.retiredAt);
  const total = live.length;
  if (locale === PRIMARY_LOCALE) {
    // The public uk catalog serves a fresh override or else sourceUk, so every live key is effective.
    return {
      code: locale,
      isSource: true,
      total,
      fresh: total,
      stale: 0,
      missing: 0,
      percent: total === 0 ? 0 : 100,
      effective: total,
      effectivePercent: total === 0 ? 0 : 100,
    };
  }
  let fresh = 0;
  let stale = 0;
  let missing = 0;
  for (const key of live) {
    const status = translationStatus(key, locale);
    if (status === "FRESH") fresh += 1;
    else if (status === "STALE") stale += 1;
    else missing += 1;
  }
  // Non-primary locales publish only fresh valid translations; stale and missing fall back to uk.
  const percent = total === 0 ? 0 : Math.round((fresh / total) * 100);
  return {
    code: locale,
    isSource: false,
    total,
    fresh,
    stale,
    missing,
    percent,
    effective: fresh,
    effectivePercent: percent,
  };
}

export type ActivationDecision =
  | { allowed: true }
  | { allowed: false; reason: "NON_UK_BLOCKED" | "ALREADY_ACTIVE" | "PRIMARY" };

/** Activation of a non-Ukrainian language is blocked by the production gate (API: NON_UK_ACTIVATION_BLOCKED). */
export function activationDecision(
  language: LanguageRecord,
  targetActive: boolean,
): ActivationDecision {
  if (language.isPrimary) return { allowed: false, reason: "PRIMARY" };
  if (language.isActive === targetActive)
    return { allowed: false, reason: "ALREADY_ACTIVE" };
  if (targetActive) return { allowed: false, reason: "NON_UK_BLOCKED" };
  return { allowed: true };
}

export function validateLanguageCode(
  code: string,
  existing: readonly LanguageRecord[],
): string | null {
  const normalized = code.trim();
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(normalized))
    return "Код має вигляд BCP-47, наприклад «en» або «en-US».";
  if (
    existing.some(
      (language) => language.code.toLowerCase() === normalized.toLowerCase(),
    )
  )
    return "Мова з таким кодом уже існує.";
  return null;
}

/* ----------------------------------------------------------- key registry */

export function validateKeyName(
  name: string,
  existing: readonly KeyRecord[],
): string | null {
  const value = name.trim();
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(value))
    return "Формат: простір.назва, лише малі латинські літери, цифри та крапки (без дефісів).";
  if (existing.some((key) => key.key === value))
    return "Ключ із такою назвою вже існує.";
  return null;
}

export function sourceEditable(key: KeyRecord): boolean {
  return key.origin === "CUSTOM" && !key.retiredAt;
}

/* ---------------------------------------------------------- concurrency */

export type SaveDecision =
  | { ok: true }
  | { ok: false; reason: "CONFLICT" | "INVALID" | "NO_CHANGE" };

/**
 * Prototype of the proposed optimistic check: a save carries the revision the
 * editor loaded; the server rejects it when the stored revision moved on.
 */
export function saveDecision(
  loadedRevision: number,
  storedRevision: number,
  value: string,
  previous: string | undefined,
  icuValid: boolean,
): SaveDecision {
  if (!icuValid) return { ok: false, reason: "INVALID" };
  if (value === (previous ?? "")) return { ok: false, reason: "NO_CHANGE" };
  if (loadedRevision !== storedRevision)
    return { ok: false, reason: "CONFLICT" };
  return { ok: true };
}

/* ------------------------------------------------------------- scenarios */

export type Tab =
  | "overview"
  | "languages"
  | "translations"
  | "registry"
  | "history";
export type ScreenMode = "ready" | "loading" | "empty" | "error" | "denied";

export type ScenarioSetup = Readonly<{
  tab: Tab;
  mode: ScreenMode;
  /** Initial selected language for the translation workspace. */
  locale: LocaleCode;
  /** Pre-selected key in the editor (translations tab). */
  editKey: string | null;
  /** Dialog opened on load, for scenarios that show one. */
  dialog:
    | "create-language"
    | "rename-language"
    | "dependencies"
    | "create-key"
    | null;
  /** Language targeted by a dialog. */
  dialogLanguage: LocaleCode | null;
  /** Editor shows the conflict banner. */
  conflict: boolean;
  /** Editor starts with an unsaved draft. */
  dirty: boolean;
  /** Filters applied on load. */
  filter: Partial<TranslationFilter>;
  /** Starting message for the page-level alert. */
  notice: string | null;
  /** Starting text of the editor draft when the scenario has unsaved changes. */
  draft: string | null;
}>;

const BASE: ScenarioSetup = {
  tab: "overview",
  mode: "ready",
  locale: "en",
  editKey: null,
  dialog: null,
  dialogLanguage: null,
  conflict: false,
  dirty: false,
  filter: {},
  notice: null,
  draft: null,
};

export const SCENARIO_SETUPS: Readonly<Record<string, ScenarioSetup>> = {
  overview: { ...BASE, editKey: "nav.news" },
  languages: { ...BASE, tab: "languages" },
  "language-create-inactive": {
    ...BASE,
    tab: "languages",
    dialog: "create-language",
  },
  "language-rename": {
    ...BASE,
    tab: "languages",
    dialog: "rename-language",
    dialogLanguage: "en",
  },
  "language-deactivate-uk-blocked": {
    ...BASE,
    tab: "languages",
    notice: "Українську мову не можна вимкнути: вона основна і завжди активна.",
  },
  "language-dependencies": {
    ...BASE,
    tab: "languages",
    dialog: "dependencies",
    dialogLanguage: "en",
  },
  "language-activate-non-uk-blocked": {
    ...BASE,
    tab: "languages",
    notice: "Активація неукраїнської мови заблокована до production-шлюзу.",
  },
  "translations-workspace": { ...BASE, tab: "translations", locale: "en" },
  "translations-search-filter": {
    ...BASE,
    tab: "translations",
    locale: "en",
    filter: { search: "login", status: "MISSING" },
  },
  "translation-edit": {
    ...BASE,
    tab: "translations",
    locale: "en",
    editKey: "auth.login.submit",
  },
  "icu-plural-edit": {
    ...BASE,
    tab: "translations",
    locale: "en",
    editKey: "news.count",
  },
  "icu-invalid": {
    ...BASE,
    tab: "translations",
    locale: "en",
    editKey: "news.count",
    dirty: true,
    draft: "{count, plural, one {# article} other {# articles}",
  },
  "translation-missing": {
    ...BASE,
    tab: "translations",
    locale: "de",
    editKey: "auth.register.submit",
  },
  "translation-stale": {
    ...BASE,
    tab: "translations",
    locale: "en",
    filter: { status: "STALE" },
    editKey: "nav.news",
  },
  "edit-conflict": {
    ...BASE,
    tab: "translations",
    locale: "en",
    editKey: "auth.login.submit",
    conflict: true,
    dirty: true,
    draft: "Sign in to continue",
  },
  "custom-key-create": { ...BASE, tab: "registry", dialog: "create-key" },
  "retired-system-key": {
    ...BASE,
    tab: "registry",
    filter: { search: "legacy", includeRetired: true },
  },
  "change-history": { ...BASE, tab: "history" },
  "unsaved-changes": {
    ...BASE,
    tab: "translations",
    locale: "en",
    editKey: "auth.login.submit",
    dirty: true,
    draft: "Sign in now",
  },
  loading: { ...BASE, mode: "loading" },
  empty: { ...BASE, mode: "empty" },
  error: { ...BASE, mode: "error" },
  "access-denied": { ...BASE, mode: "denied" },
};

export const SCENARIO_IDS = Object.keys(SCENARIO_SETUPS);

export function setupFor(scenario: string): ScenarioSetup {
  return SCENARIO_SETUPS[scenario] ?? SCENARIO_SETUPS.overview!;
}
