/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-gateway.ts
 *
 * 🎯 Purpose:
 * Reads the public localization contract under a per-caller time budget, validates
 * responses before caching, and caches snapshots per locale.
 *
 * ⚠️ Important:
 * • Shared reads are not cancelled because one caller ran out of budget. Each
 *   caller waits at most its own remaining budget.
 * • A caller with no budget left starts no network operation.
 * • Stale snapshots are used only for transient failures (Unavailable), within
 *   maxStaleMs. A confirmed NotFound or confirmed deactivation removes the entry.
 * • Generation tokens: a read that started before invalidate() or retainOnly()
 *   never writes its result back into the cache.
 * • Invalidation is process-local. Other Web instances see a change after ttlMs.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { normalizeLocaleCode } from "@dss/localization";

import {
  LocalizationBudgetExhaustedError,
  LocalizationMalformedError,
  LocalizationUnavailableError,
  localizationErrorKind,
} from "./localization-errors";
import {
  type CatalogSnapshot,
  validateCatalogSnapshot,
} from "./localization-snapshot";

/**
 * Executes one public GraphQL operation and resolves its `data`.
 * Must throw LocalizationNotFoundError only for a confirmed NOT_FOUND,
 * LocalizationUnavailableError for transient failures.
 */
export type LocalizationTransport = (
  operation: "activeLocales" | "catalog",
  variables: { locale?: string },
  signal: AbortSignal,
) => Promise<unknown>;

export type GatewayOptions = {
  transport: LocalizationTransport;
  /** Upper bound of one shared HTTP request. */
  requestTimeoutMs: number;
  /** How long a validated snapshot is served without a new read. */
  ttlMs: number;
  /** How long an expired snapshot may still be served after a transient failure. */
  maxStaleMs: number;
  now?: () => number;
};

export type Budget = { remaining(): number };

export function createBudget(totalMs: number, now: () => number): Budget {
  const deadline = now() + totalMs;
  return { remaining: () => Math.max(0, deadline - now()) };
}

export type ActiveLocales = { codes: string[]; confirmed: boolean };

type Entry = { snapshot: CatalogSnapshot; storedAt: number };
type ActiveEntry = { codes: string[]; storedAt: number };

function callerWait<T>(work: Promise<T>, budget: Budget): Promise<T> {
  const remaining = budget.remaining();
  if (remaining <= 0)
    return Promise.reject(new LocalizationBudgetExhaustedError());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new LocalizationBudgetExhaustedError()),
      remaining,
    );
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export class LocalizationGateway {
  private readonly now: () => number;
  private readonly entries = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<CatalogSnapshot>>();
  private readonly localeGeneration = new Map<string, number>();
  private epoch = 0;

  private activeEntry: ActiveEntry | null = null;
  private activeInflight: Promise<ActiveLocales> | null = null;
  private activeGeneration = 0;

  constructor(private readonly options: GatewayOptions) {
    this.now = options.now ?? Date.now;
  }

  /** A fresh budget for one page render. */
  newBudget(totalMs: number): Budget {
    return createBudget(totalMs, this.now);
  }

  private generationOf(locale: string): string {
    return `${this.epoch}:${this.localeGeneration.get(locale) ?? 0}`;
  }

  private requestSignal(): AbortSignal {
    return AbortSignal.timeout(this.options.requestTimeoutMs);
  }

  /**
   * Active locales. `authoritative: true` bypasses the cache and never falls
   * back to stale data; the caller must not act on a failure (for example, must
   * not change the locale cookie).
   */
  activeLocales(
    budget: Budget,
    options: { authoritative?: boolean } = {},
  ): Promise<ActiveLocales> {
    if (options.authoritative === true) {
      // Never joins a shared read and never uses stale data. Used before a
      // decision that must reflect the current state (locale change).
      if (budget.remaining() <= 0) {
        return Promise.reject(new LocalizationBudgetExhaustedError());
      }
      const direct = this.options
        .transport("activeLocales", {}, this.requestSignal())
        .then((data) => {
          const codes = parseActiveLocales(data);
          this.activeEntry = { codes, storedAt: this.now() };
          this.retainOnly(codes);
          return { codes, confirmed: true };
        })
        .catch((error: unknown) => {
          throw normalizeError(error);
        });
      return callerWait(direct, budget);
    }
    const entry = this.activeEntry;
    if (entry && this.now() - entry.storedAt < this.options.ttlMs) {
      return Promise.resolve({ codes: entry.codes, confirmed: true });
    }
    if (budget.remaining() <= 0) {
      return Promise.reject(new LocalizationBudgetExhaustedError());
    }
    if (!this.activeInflight) {
      const generation = this.activeGeneration;
      const shared: Promise<ActiveLocales> = this.options
        .transport("activeLocales", {}, this.requestSignal())
        .then((data) => {
          const codes = parseActiveLocales(data);
          if (generation === this.activeGeneration) {
            this.activeEntry = { codes, storedAt: this.now() };
            this.retainOnly(codes);
          }
          return { codes, confirmed: true };
        })
        .catch((error: unknown) => {
          if (
            localizationErrorKind(error) === "unavailable" &&
            entry &&
            this.now() - entry.storedAt < this.options.maxStaleMs
          ) {
            return { codes: entry.codes, confirmed: false };
          }
          throw normalizeError(error);
        })
        .finally(() => {
          if (this.activeInflight === shared) this.activeInflight = null;
        });
      this.activeInflight = shared;
    }
    return callerWait(this.activeInflight, budget);
  }

  /**
   * Validated snapshot of one locale, shared across callers. A caller that
   * joins an in-flight read waits only for its own remaining budget.
   */
  catalog(locale: string, budget: Budget): Promise<CatalogSnapshot> {
    const entry = this.entries.get(locale);
    if (entry && this.now() - entry.storedAt < this.options.ttlMs) {
      return Promise.resolve(entry.snapshot);
    }
    if (budget.remaining() <= 0) {
      return Promise.reject(new LocalizationBudgetExhaustedError());
    }
    let shared = this.inflight.get(locale);
    if (!shared) {
      const generation = this.generationOf(locale);
      const read: Promise<CatalogSnapshot> = this.options
        .transport("catalog", { locale }, this.requestSignal())
        .then((data) => {
          const raw = (data as { localizationCatalog?: unknown } | null)
            ?.localizationCatalog;
          const { snapshot } = validateCatalogSnapshot(raw, locale);
          if (generation === this.generationOf(locale)) {
            this.entries.set(locale, { snapshot, storedAt: this.now() });
          }
          return snapshot;
        })
        .catch((error: unknown) => {
          const kind = localizationErrorKind(error);
          if (kind === "not-found") {
            // Confirmed: the locale is not available. Never serve stale data.
            this.entries.delete(locale);
          }
          if (
            (kind === "unavailable" || kind === "malformed") &&
            entry &&
            this.now() - entry.storedAt < this.options.maxStaleMs
          ) {
            return entry.snapshot;
          }
          throw normalizeError(error);
        })
        .finally(() => {
          if (this.inflight.get(locale) === read) this.inflight.delete(locale);
        });
      this.inflight.set(locale, read);
      shared = read;
    }
    return callerWait(shared, budget);
  }

  /** Invalidates one locale, or every locale when called without arguments. */
  invalidate(locale?: string): void {
    if (locale === undefined) {
      this.epoch += 1;
      this.entries.clear();
      this.inflight.clear();
      this.activeEntry = null;
      this.activeInflight = null;
      this.activeGeneration += 1;
      return;
    }
    this.localeGeneration.set(
      locale,
      (this.localeGeneration.get(locale) ?? 0) + 1,
    );
    this.entries.delete(locale);
    this.inflight.delete(locale);
  }

  /** Removes every locale not in the active list. Confirmed deactivation. */
  retainOnly(activeCodes: readonly string[]): void {
    const keep = new Set(activeCodes);
    const known = new Set<string>([
      ...this.entries.keys(),
      ...this.inflight.keys(),
    ]);
    for (const code of known) {
      if (!keep.has(code)) this.invalidate(code);
    }
  }
}

/** Validates the activeLocales payload. Unknown or invalid codes are skipped. */
export function parseActiveLocales(data: unknown): string[] {
  const rows = (data as { localizationActiveLocales?: unknown } | null)
    ?.localizationActiveLocales;
  if (!Array.isArray(rows)) {
    throw new LocalizationMalformedError("activeLocales");
  }
  const codes = new Set<string>(["uk"]);
  for (const row of rows) {
    const code = normalizeLocaleCode((row as { code?: unknown } | null)?.code);
    if (code !== null) codes.add(code);
  }
  return [...codes];
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error && localizationErrorKind(error) !== "unknown") {
    return error;
  }
  if (error instanceof Error && error.name === "AbortError") {
    return new LocalizationUnavailableError("request aborted");
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    return new LocalizationUnavailableError("request timed out");
  }
  return new LocalizationUnavailableError();
}
