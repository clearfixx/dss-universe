/**
 * Localization Center domain model for the web client (LOC-04G G2).
 *
 * Pure types and failure classification. No server imports here, so the
 * classification is testable in isolation. Field names mirror the API schema
 * (AdminLocalizationLanguage, AdminLocalizationKey, ...) exactly.
 */

export type LocalizationCoverage = {
  totalKeys: number;
  fresh: number;
  stale: number;
  missing: number;
};

export type LanguageView = {
  id: string;
  generationId: string;
  code: string;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
  version: number;
  updatedAt: string;
  coverage: LocalizationCoverage;
};

export type TranslationView = {
  generationId: string;
  version: number;
  locale: string;
  value: string;
  status: string;
  invalid: boolean;
  sourceVersion: number;
  updatedAt: string;
  updatedById: string | null;
};

export type KeyView = {
  id: string;
  generationId: string;
  key: string;
  namespace: string;
  origin: string;
  sourceUk: string;
  sourceVersion: number;
  context: string | null;
  version: number;
  updatedAt: string;
  retiredAt: string | null;
  selectedStatus: string | null;
  translations: TranslationView[];
};

export type KeyPageView = {
  items: KeyView[];
  page: number;
  pageSize: number;
  total: number;
};

export type DeletionPreviewView = {
  code: string;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
  translationCount: number;
  canDelete: boolean;
  blockers: string[];
  dependencies: { category: string; model: string; count: number }[];
};

export type HistoryEntryView = {
  id: string;
  keyCode: string;
  languageCode: string;
  action: string;
  actorId: string;
  createdAt: string;
  previousValue: string | null;
  newValue: string | null;
  sourceVersion: number;
  auditRecordId: string | null;
};

/** Concurrency reasons the API returns on CONFLICT (LOC-04F). */
export type ConflictReason =
  | "STALE_VERSION"
  | "GENERATION_CHANGED"
  | "RECORD_DELETED"
  | "ALREADY_EXISTS"
  | "SOURCE_CHANGED"
  | "KEY_RETIRED"
  | "UNKNOWN";

/** Typed failure of a Localization Center read or write. */
export type LocalizationFailure =
  | { kind: "unauthenticated" }
  | { kind: "denied"; code: "FORBIDDEN" | "ADMIN_ELEVATION_REQUIRED" }
  | {
      kind: "conflict";
      reason: ConflictReason;
      currentVersion?: number;
      currentGenerationId?: string;
      currentSourceVersion?: number;
    }
  | { kind: "validation" }
  | { kind: "unavailable" };

export type LocalizationOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; failure: LocalizationFailure };

const CONFLICT_REASONS: readonly ConflictReason[] = [
  "STALE_VERSION",
  "GENERATION_CHANGED",
  "RECORD_DELETED",
  "ALREADY_EXISTS",
  "SOURCE_CHANGED",
  "KEY_RETIRED",
];

const VALIDATION_CODES = new Set(["BAD_USER_INPUT", "INVALID_INPUT", "BAD_REQUEST"]);
const DENIED_CODES = new Set(["FORBIDDEN", "ACCESS_DENIED"]);

/**
 * Maps a transport code and the allowlisted conflict details to a failure.
 * Anything unknown is "unavailable": the client fails closed and shows no
 * protected data for it.
 */
export function classifyFailure(
  code: string,
  details: {
    reason?: unknown;
    currentVersion?: unknown;
    currentGenerationId?: unknown;
    currentSourceVersion?: unknown;
  } = {},
): LocalizationFailure {
  if (code === "UNAUTHENTICATED") return { kind: "unauthenticated" };
  if (code === "ADMIN_ELEVATION_REQUIRED") {
    return { kind: "denied", code: "ADMIN_ELEVATION_REQUIRED" };
  }
  if (DENIED_CODES.has(code)) return { kind: "denied", code: "FORBIDDEN" };
  if (VALIDATION_CODES.has(code)) return { kind: "validation" };
  if (code === "CONFLICT") {
    const reason = CONFLICT_REASONS.includes(details.reason as ConflictReason)
      ? (details.reason as ConflictReason)
      : "UNKNOWN";
    return {
      kind: "conflict",
      reason,
      ...(typeof details.currentVersion === "number"
        ? { currentVersion: details.currentVersion }
        : {}),
      ...(typeof details.currentGenerationId === "string"
        ? { currentGenerationId: details.currentGenerationId }
        : {}),
      ...(typeof details.currentSourceVersion === "number"
        ? { currentSourceVersion: details.currentSourceVersion }
        : {}),
    };
  }
  return { kind: "unavailable" };
}

/**
 * What the editor must do after a conflict. SOURCE_CHANGED needs a fresh read
 * of the Ukrainian source; a generation change or deletion means the record
 * is no longer the one the editor saw; a stale version means the server has
 * a newer value to compare with the local draft.
 */
export type ConflictAction =
  | "REVIEW_SOURCE"
  | "RELOAD_RECORD"
  | "COMPARE_WITH_SERVER"
  | "NONE";

export function conflictAction(reason: ConflictReason): ConflictAction {
  switch (reason) {
    case "SOURCE_CHANGED":
      return "REVIEW_SOURCE";
    case "GENERATION_CHANGED":
    case "RECORD_DELETED":
      return "RELOAD_RECORD";
    case "STALE_VERSION":
      return "COMPARE_WITH_SERVER";
    default:
      return "NONE";
  }
}

export type HistoryPageView = {
  items: HistoryEntryView[];
  total: number;
  page: number;
  pageSize: number;
};
