/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-errors.ts
 *
 * 🎯 Purpose:
 * Error classes that tell the cache what a failure means:
 * - Unavailable: transient (network, timeout, service down). Stale data may be used.
 * - NotFound: the API confirmed the locale is not available. Never use stale data.
 * - Malformed: the response is not a valid contract response. Never cached.
 * - BudgetExhausted: the caller has no time left; no network call is started.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export class LocalizationUnavailableError extends Error {
  readonly kind = "unavailable" as const;
  constructor(message = "localization API unavailable") {
    super(message);
    this.name = "LocalizationUnavailableError";
  }
}

export class LocalizationNotFoundError extends Error {
  readonly kind = "not-found" as const;
  constructor(message = "localization not found") {
    super(message);
    this.name = "LocalizationNotFoundError";
  }
}

export class LocalizationMalformedError extends Error {
  readonly kind = "malformed" as const;
  constructor(readonly issue: string) {
    super(`localization response rejected: ${issue}`);
    this.name = "LocalizationMalformedError";
  }
}

export class LocalizationBudgetExhaustedError extends Error {
  readonly kind = "budget" as const;
  constructor() {
    super("localization time budget exhausted");
    this.name = "LocalizationBudgetExhaustedError";
  }
}

export type LocalizationErrorKind =
  | "unavailable"
  | "not-found"
  | "malformed"
  | "budget";

/** Returns the kind of a known localization error, or "unknown". */
export function localizationErrorKind(
  error: unknown,
): LocalizationErrorKind | "unknown" {
  if (typeof error === "object" && error !== null && "kind" in error) {
    const kind = (error as { kind: unknown }).kind;
    if (
      kind === "unavailable" ||
      kind === "not-found" ||
      kind === "malformed" ||
      kind === "budget"
    ) {
      return kind;
    }
  }
  return "unknown";
}
