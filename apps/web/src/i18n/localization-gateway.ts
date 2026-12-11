/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-gateway.ts
 *
 * 🎯 Purpose:
 * Reads the public localization contract with a total time budget, validates
 * every response before caching, and caches snapshots per locale with bounded
 * staleness and request deduplication.
 *
 * ⚠️ Important:
 * • Each request gets min(per-request timeout, remaining budget), so sequential
 *   calls cannot add up beyond the total budget.
 * • The transport is injected. Production passes the Apollo client; tests pass a
 *   real HTTP transport against a slow server.
 * • The cache holds only public snapshots. It never depends on a session.
 * • Invalidation is TTL-based. A changed translation becomes visible after at
 *   most `ttlMs` per Web instance. No instant invalidation is promised.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { normalizeLocaleCode } from "@dss/localization";
import {
  type CatalogSnapshot,
  validateCatalogSnapshot,
} from "./localization-snapshot";

/** Executes one public GraphQL operation and resolves its `data`. */
export type LocalizationTransport = (
  operation: "activeLocales" | "catalog",
  variables: { locale?: string },
  signal: AbortSignal,
) => Promise<unknown>;

export type GatewayOptions = {
  transport: LocalizationTransport;
  /** Per-request upper bound. */
  requestTimeoutMs: number;
  /** Total budget for one page's localization reads. */
  totalBudgetMs: number;
  /** How long a validated snapshot is served without a new read. */
  ttlMs: number;
  /** How long an expired snapshot may still be served while the API is down. */
  maxStaleMs: number;
  now?: () => number;
};

export type Budget = { remaining(): number };

export function createBudget(totalMs: number, now: () => number): Budget {
  const deadline = now() + totalMs;
  return { remaining: () => Math.max(0, deadline - now()) };
}

type Entry = { snapshot: CatalogSnapshot; storedAt: number };

export class LocalizationGateway {
  private readonly now: () => number;
  private readonly entries = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<CatalogSnapshot>>();
  private activeLocalesEntry: { codes: string[]; storedAt: number } | null =
    null;

  constructor(private readonly options: GatewayOptions) {
    this.now = options.now ?? Date.now;
  }

  /** A fresh budget for one page render. */
  newBudget(): Budget {
    return createBudget(this.options.totalBudgetMs, this.now);
  }

  private signalFor(budget: Budget): AbortSignal {
    const remaining = budget.remaining();
    return AbortSignal.timeout(
      Math.max(1, Math.min(this.options.requestTimeoutMs, remaining)),
    );
  }

  /** Active locales, canonical, deduplicated. Cached for `ttlMs`. */
  async activeLocales(budget: Budget): Promise<string[]> {
    const cached = this.activeLocalesEntry;
    if (cached && this.now() - cached.storedAt < this.options.ttlMs) {
      return cached.codes;
    }
    try {
      const data = (await this.options.transport(
        "activeLocales",
        {},
        this.signalFor(budget),
      )) as { localizationActiveLocales?: unknown } | null;
      const rows = Array.isArray(data?.localizationActiveLocales)
        ? data.localizationActiveLocales
        : [];
      const codes = new Set<string>(["uk"]);
      for (const row of rows) {
        const code = normalizeLocaleCode(
          (row as { code?: unknown } | null)?.code,
        );
        if (code !== null) codes.add(code);
      }
      this.activeLocalesEntry = { codes: [...codes], storedAt: this.now() };
      this.retainOnly([...codes]);
      return [...codes];
    } catch (error) {
      if (cached && this.now() - cached.storedAt < this.options.maxStaleMs) {
        return cached.codes;
      }
      throw error;
    }
  }

  /**
   * Validated snapshot of one locale. Concurrent callers share one read
   * (stampede protection). On failure an expired snapshot is served only
   * within `maxStaleMs`; a disabled locale is removed by `retainOnly`.
   */
  catalog(locale: string, budget: Budget): Promise<CatalogSnapshot> {
    const entry = this.entries.get(locale);
    if (entry && this.now() - entry.storedAt < this.options.ttlMs) {
      return Promise.resolve(entry.snapshot);
    }
    const pending = this.inflight.get(locale);
    if (pending) return pending;

    const read = this.options
      .transport("catalog", { locale }, this.signalFor(budget))
      .then((data) => {
        const raw = (data as { localizationCatalog?: unknown } | null)
          ?.localizationCatalog;
        const { snapshot } = validateCatalogSnapshot(raw, locale);
        this.entries.set(locale, { snapshot, storedAt: this.now() });
        return snapshot;
      })
      .catch((error: unknown) => {
        if (entry && this.now() - entry.storedAt < this.options.maxStaleMs) {
          return entry.snapshot;
        }
        throw error;
      })
      .finally(() => {
        this.inflight.delete(locale);
      });
    this.inflight.set(locale, read);
    return read;
  }

  /** Explicit invalidation of one locale, or of every locale. */
  invalidate(locale?: string): void {
    if (locale === undefined) {
      this.entries.clear();
      this.activeLocalesEntry = null;
    } else {
      this.entries.delete(locale);
    }
  }

  /** Drops entries of locales that are no longer active. */
  retainOnly(activeCodes: readonly string[]): void {
    const keep = new Set(activeCodes);
    for (const code of this.entries.keys()) {
      if (!keep.has(code)) this.entries.delete(code);
    }
  }
}
