// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  LocalizationGateway,
  type LocalizationTransport,
  createBudget,
} from "./localization-gateway";

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

const CATALOG = (locale: string, version: number, badge: string) => ({
  localizationCatalog: {
    locale,
    version,
    messages: [{ key: "locale.default.badge", value: badge }],
  },
});

function gateway(
  mock: ReturnType<typeof vi.fn>,
  c: ReturnType<typeof clock>,
  overrides: Partial<ConstructorParameters<typeof LocalizationGateway>[0]> = {},
) {
  return new LocalizationGateway({
    transport: mock as unknown as LocalizationTransport,
    requestTimeoutMs: 2000,
    totalBudgetMs: 3000,
    ttlMs: 1000,
    maxStaleMs: 5000,
    now: c.now,
    ...overrides,
  });
}

describe("budget", () => {
  it("reports the remaining time and never goes below zero", () => {
    const c = clock();
    const budget = createBudget(500, c.now);
    c.advance(200);
    expect(budget.remaining()).toBe(300);
    c.advance(900);
    expect(budget.remaining()).toBe(0);
  });
});

describe("catalog cache", () => {
  it("serves a fresh snapshot without a new read", async () => {
    const c = clock();
    const transport = vi.fn().mockResolvedValue(CATALOG("uk", 1, "Основна"));
    const gw = gateway(transport, c);
    const budget = gw.newBudget();
    await gw.catalog("uk", budget);
    await gw.catalog("uk", budget);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent reads of the same locale (stampede protection)", async () => {
    const c = clock();
    let release!: (value: unknown) => void;
    const transport = vi.fn(
      () => new Promise((resolve) => (release = resolve)),
    );
    const gw = gateway(transport, c);
    const budget = gw.newBudget();
    const a = gw.catalog("en", budget);
    const b = gw.catalog("en", budget);
    release(CATALOG("en", 2, "Default"));
    await expect(Promise.all([a, b])).resolves.toHaveLength(2);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("isolates locales: a value of one locale is never served for another", async () => {
    const c = clock();
    const transport = vi.fn(async (_op, variables: { locale: string }) =>
      CATALOG(
        variables.locale,
        1,
        variables.locale === "en" ? "Default" : "Основна",
      ),
    );
    const gw = gateway(transport, c);
    const budget = gw.newBudget();
    expect(
      (await gw.catalog("en", budget)).messages["locale.default.badge"],
    ).toBe("Default");
    expect(
      (await gw.catalog("uk", budget)).messages["locale.default.badge"],
    ).toBe("Основна");
  });

  it("re-reads after the TTL", async () => {
    const c = clock();
    const transport = vi.fn().mockResolvedValue(CATALOG("uk", 1, "Основна"));
    const gw = gateway(transport, c);
    await gw.catalog("uk", gw.newBudget());
    c.advance(1001);
    await gw.catalog("uk", gw.newBudget());
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("serves an expired snapshot only within maxStaleMs when the API fails", async () => {
    const c = clock();
    const transport = vi
      .fn()
      .mockResolvedValueOnce(CATALOG("uk", 1, "Основна"))
      .mockRejectedValue(new Error("down"));
    const gw = gateway(transport, c);
    await gw.catalog("uk", gw.newBudget());
    c.advance(2000);
    await expect(gw.catalog("uk", gw.newBudget())).resolves.toMatchObject({
      version: 1,
    });
    c.advance(10_000);
    await expect(gw.catalog("uk", gw.newBudget())).rejects.toThrow("down");
  });

  it("never caches a malformed response", async () => {
    const c = clock();
    const transport = vi
      .fn()
      .mockResolvedValueOnce(CATALOG("de", 1, "x"))
      .mockResolvedValueOnce(CATALOG("uk", 1, "Основна"));
    const gw = gateway(transport, c);
    await expect(gw.catalog("uk", gw.newBudget())).rejects.toThrow(
      /wrong-locale/,
    );
    await expect(gw.catalog("uk", gw.newBudget())).resolves.toMatchObject({
      locale: "uk",
    });
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("drops a disabled locale from the cache when the active list changes", async () => {
    const c = clock();
    const transport = vi.fn().mockResolvedValue(CATALOG("en", 1, "Default"));
    const gw = gateway(transport, c);
    await gw.catalog("en", gw.newBudget());
    gw.retainOnly(["uk"]);
    transport.mockRejectedValueOnce(new Error("not available"));
    await expect(gw.catalog("en", gw.newBudget())).rejects.toThrow(
      "not available",
    );
  });

  it("invalidates one locale or all of them on demand", async () => {
    const c = clock();
    const transport = vi.fn().mockResolvedValue(CATALOG("uk", 1, "Основна"));
    const gw = gateway(transport, c);
    await gw.catalog("uk", gw.newBudget());
    gw.invalidate("uk");
    await gw.catalog("uk", gw.newBudget());
    gw.invalidate();
    await gw.catalog("uk", gw.newBudget());
    expect(transport).toHaveBeenCalledTimes(3);
  });
});

describe("active locales", () => {
  it("canonicalizes, deduplicates and always includes uk", async () => {
    const c = clock();
    const transport = vi.fn().mockResolvedValue({
      localizationActiveLocales: [
        { code: "en-us" },
        { code: "EN-US" },
        { code: "bad code" },
      ],
    });
    const gw = gateway(transport, c);
    expect(await gw.activeLocales(gw.newBudget())).toEqual(["uk", "en-US"]);
  });
});
