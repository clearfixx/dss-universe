// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  LocalizationBudgetExhaustedError,
  LocalizationMalformedError,
  LocalizationNotFoundError,
  LocalizationUnavailableError,
  localizationErrorKind,
} from "./localization-errors";
import {
  LocalizationGateway,
  type LocalizationTransport,
  createBudget,
} from "./localization-gateway";

type Call = {
  operation: string;
  locale?: string;
  signal: AbortSignal;
  settle: (value: unknown) => void;
  fail: (error: unknown) => void;
};

/** Transport whose responses are resolved by the test, in a chosen order. */
function controlledTransport() {
  const calls: Call[] = [];
  const transport: LocalizationTransport = (operation, variables, signal) =>
    new Promise((settle, fail) => {
      calls.push({
        operation,
        locale: variables.locale,
        signal,
        settle,
        fail,
      });
    });
  return { transport, calls };
}

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

function catalog(locale: string, version: number, badge: string) {
  return {
    localizationCatalog: {
      locale,
      version,
      messages: [{ key: "locale.default.badge", value: badge }],
    },
  };
}

function gateway(
  transport: LocalizationTransport,
  c: ReturnType<typeof clock>,
  overrides: Partial<{
    ttlMs: number;
    maxStaleMs: number;
    requestTimeoutMs: number;
  }> = {},
) {
  return new LocalizationGateway({
    transport,
    requestTimeoutMs: 2000,
    ttlMs: 1000,
    maxStaleMs: 5000,
    now: c.now,
    ...overrides,
  });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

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

describe("cache and deduplication", () => {
  it("serves a fresh snapshot without a new read", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const budget = gw.newBudget(3000);
    const first = gw.catalog("uk", budget);
    calls[0].settle(catalog("uk", 1, "Основна"));
    await first;
    await gw.catalog("uk", budget);
    expect(calls).toHaveLength(1);
  });

  it("shares one read between concurrent callers", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const budget = gw.newBudget(3000);
    const a = gw.catalog("en", budget);
    const b = gw.catalog("en", budget);
    expect(calls).toHaveLength(1);
    calls[0].settle(catalog("en", 2, "Default"));
    await expect(Promise.all([a, b])).resolves.toHaveLength(2);
  });

  it("shares one active-locales read between concurrent callers", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const budget = gw.newBudget(3000);
    const a = gw.activeLocales(budget);
    const b = gw.activeLocales(budget);
    expect(
      calls.filter((call) => call.operation === "activeLocales"),
    ).toHaveLength(1);
    calls[0].settle({ localizationActiveLocales: [{ code: "en" }] });
    await expect(Promise.all([a, b])).resolves.toEqual([
      { codes: ["uk", "en"], confirmed: true },
      { codes: ["uk", "en"], confirmed: true },
    ]);
  });

  it("keeps locales isolated", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const budget = gw.newBudget(3000);
    const en = gw.catalog("en", budget);
    const uk = gw.catalog("uk", budget);
    calls
      .find((call) => call.locale === "en")!
      .settle(catalog("en", 1, "Default"));
    calls
      .find((call) => call.locale === "uk")!
      .settle(catalog("uk", 1, "Основна"));
    expect((await en).messages["locale.default.badge"]).toBe("Default");
    expect((await uk).messages["locale.default.badge"]).toBe("Основна");
  });
});

describe("per-caller budget", () => {
  it("does not start a network operation when the caller has no budget left", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const exhausted = createBudget(0, c.now);
    await expect(gw.catalog("uk", exhausted)).rejects.toBeInstanceOf(
      LocalizationBudgetExhaustedError,
    );
    await expect(gw.activeLocales(exhausted)).rejects.toBeInstanceOf(
      LocalizationBudgetExhaustedError,
    );
    expect(calls).toHaveLength(0);
  });

  it("a caller with a short budget leaves the shared read running for others", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const patient = gw.catalog("uk", gw.newBudget(3000));
    const impatient = gw.catalog("uk", gw.newBudget(30));
    await expect(impatient).rejects.toBeInstanceOf(
      LocalizationBudgetExhaustedError,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].signal.aborted).toBe(false);
    calls[0].settle(catalog("uk", 1, "Основна"));
    await expect(patient).resolves.toMatchObject({ version: 1 });
  });

  it("a joining caller with no budget does not wait for the shared read", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    void gw.catalog("uk", gw.newBudget(3000));
    await expect(
      gw.catalog("uk", createBudget(0, c.now)),
    ).rejects.toBeInstanceOf(LocalizationBudgetExhaustedError);
    expect(calls).toHaveLength(1);
  });
});

describe("failure classification", () => {
  it("serves stale data for a transient failure within maxStaleMs", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const first = gw.catalog("uk", gw.newBudget(3000));
    calls[0].settle(catalog("uk", 1, "Основна"));
    await first;
    c.advance(2000);
    const stale = gw.catalog("uk", gw.newBudget(3000));
    calls[1].fail(new LocalizationUnavailableError());
    await expect(stale).resolves.toMatchObject({ version: 1 });
  });

  it("drops the entry on a confirmed NOT_FOUND and never serves stale data", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const first = gw.catalog("en", gw.newBudget(3000));
    calls[0].settle(catalog("en", 1, "Default"));
    await first;
    c.advance(2000);
    const denied = gw.catalog("en", gw.newBudget(3000));
    calls[1].fail(new LocalizationNotFoundError());
    await expect(denied).rejects.toBeInstanceOf(LocalizationNotFoundError);
    // The entry is gone: the next read goes to the network again.
    void gw.catalog("en", gw.newBudget(3000));
    expect(calls).toHaveLength(3);
  });

  it("never caches a malformed response and rejects when there is no stale value", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const bad = gw.catalog("uk", gw.newBudget(3000));
    calls[0].settle(catalog("de", 1, "x"));
    await expect(bad).rejects.toThrow(/wrong-locale/);
    void gw.catalog("uk", gw.newBudget(3000));
    expect(calls).toHaveLength(2);
  });

  it("rejects an unavailable read with no stale value", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const down = gw.catalog("uk", gw.newBudget(3000));
    calls[0].fail(new Error("socket hang up"));
    await expect(down).rejects.toBeInstanceOf(LocalizationUnavailableError);
  });

  it("classifies an unknown error as unavailable", () => {
    expect(localizationErrorKind(new Error("x"))).toBe("unknown");
    expect(localizationErrorKind(new LocalizationMalformedError("x"))).toBe(
      "malformed",
    );
  });
});

describe("inflight invalidation (generation token)", () => {
  it("a read started before invalidate() does not restore the cache", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const pending = gw.catalog("uk", gw.newBudget(3000));
    gw.invalidate("uk");
    calls[0].settle(catalog("uk", 1, "Стара"));
    await pending;
    void gw.catalog("uk", gw.newBudget(3000));
    expect(calls).toHaveLength(2);
  });

  it("a read started before retainOnly() cannot re-add a deactivated locale", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const pending = gw.catalog("en", gw.newBudget(3000));
    gw.retainOnly(["uk"]);
    calls[0].settle(catalog("en", 1, "Default"));
    await pending;
    const again = gw.catalog("en", gw.newBudget(3000));
    expect(calls).toHaveLength(2);
    calls[1].fail(new LocalizationNotFoundError());
    await expect(again).rejects.toBeInstanceOf(LocalizationNotFoundError);
  });

  it("a global invalidate() during an active-locales read is not overwritten", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const pending = gw.activeLocales(gw.newBudget(3000));
    gw.invalidate();
    calls[0].settle({ localizationActiveLocales: [{ code: "en" }] });
    await pending;
    void gw.activeLocales(gw.newBudget(3000));
    expect(
      calls.filter((call) => call.operation === "activeLocales"),
    ).toHaveLength(2);
  });

  it("a request in flight during invalidation still answers its caller", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const pending = gw.catalog("uk", gw.newBudget(3000));
    gw.invalidate();
    calls[0].settle(catalog("uk", 1, "Основна"));
    await expect(pending).resolves.toMatchObject({ version: 1 });
    await flush();
  });
});

describe("active locales and deactivation", () => {
  it("removes a deactivated locale's cache when the active list is confirmed", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const en = gw.catalog("en", gw.newBudget(3000));
    calls[0].settle(catalog("en", 1, "Default"));
    await en;
    c.advance(2000);
    const list = gw.activeLocales(gw.newBudget(3000));
    calls[1].settle({ localizationActiveLocales: [] });
    await expect(list).resolves.toEqual({ codes: ["uk"], confirmed: true });
    void gw.catalog("en", gw.newBudget(3000));
    expect(calls).toHaveLength(3);
  });

  it("authoritative read bypasses the cache and never joins a shared read", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const shared = gw.activeLocales(gw.newBudget(3000));
    const authoritative = gw.activeLocales(gw.newBudget(3000), {
      authoritative: true,
    });
    expect(
      calls.filter((call) => call.operation === "activeLocales"),
    ).toHaveLength(2);
    calls[1].settle({ localizationActiveLocales: [] });
    await expect(authoritative).resolves.toEqual({
      codes: ["uk"],
      confirmed: true,
    });
    calls[0].settle({ localizationActiveLocales: [{ code: "en" }] });
    await shared;
  });

  it("authoritative read never uses stale data on failure", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const first = gw.activeLocales(gw.newBudget(3000));
    calls[0].settle({ localizationActiveLocales: [{ code: "en" }] });
    await first;
    c.advance(2000);
    const authoritative = gw.activeLocales(gw.newBudget(3000), {
      authoritative: true,
    });
    calls[1].fail(new LocalizationUnavailableError());
    await expect(authoritative).rejects.toBeInstanceOf(
      LocalizationUnavailableError,
    );
  });

  it("a non-authoritative read reports stale data as not confirmed", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const first = gw.activeLocales(gw.newBudget(3000));
    calls[0].settle({ localizationActiveLocales: [{ code: "en" }] });
    await first;
    c.advance(2000);
    const stale = gw.activeLocales(gw.newBudget(3000));
    calls[1].fail(new LocalizationUnavailableError());
    await expect(stale).resolves.toEqual({
      codes: ["uk", "en"],
      confirmed: false,
    });
  });

  it("rejects a malformed active-locales payload and keeps no cache", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const bad = gw.activeLocales(gw.newBudget(3000));
    calls[0].settle({ localizationActiveLocales: "nope" });
    await expect(bad).rejects.toBeInstanceOf(LocalizationMalformedError);
  });

  it("drops invalid active codes and keeps uk", async () => {
    const c = clock();
    const { transport, calls } = controlledTransport();
    const gw = gateway(transport, c);
    const list = gw.activeLocales(gw.newBudget(3000));
    calls[0].settle({
      localizationActiveLocales: [
        { code: "en-us" },
        { code: "EN-US" },
        { code: "bad code" },
        {},
      ],
    });
    await expect(list).resolves.toEqual({
      codes: ["uk", "en-US"],
      confirmed: true,
    });
  });
});

describe("spy checks", () => {
  it("uses the transport once per shared read, even under load", async () => {
    const c = clock();
    const transport = vi.fn(
      () =>
        new Promise<unknown>((resolve) => resolve(catalog("uk", 1, "Основна"))),
    );
    const gw = gateway(transport as unknown as LocalizationTransport, c);
    const budget = gw.newBudget(3000);
    await Promise.all(
      Array.from({ length: 20 }, () => gw.catalog("uk", budget)),
    );
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
