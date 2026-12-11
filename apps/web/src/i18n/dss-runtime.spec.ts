// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  active: ["uk"] as string[],
  activeFails: false,
  catalogs: {} as Record<string, unknown>,
  calls: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: (fn: unknown) => fn,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "dss_locale" && state.cookie !== undefined
        ? { name, value: state.cookie }
        : undefined,
  }),
}));
vi.mock("./catalog-source", () => ({
  createPageLocalization: () => ({
    activeLocales: async () => {
      state.calls.push("active");
      if (state.activeFails) throw new Error("down");
      return { codes: state.active, confirmed: true };
    },
    catalog: async (locale: string) => {
      state.calls.push(`catalog:${locale}`);
      const value = state.catalogs[locale];
      if (value === undefined) {
        const { LocalizationNotFoundError } =
          await import("./localization-errors");
        throw new LocalizationNotFoundError();
      }
      return value;
    },
  }),
}));

import { getDssRuntime } from "./dss-runtime.server";

const BADGE = "locale.default.badge";
const snap = (locale: string, badge: string) => ({
  locale,
  version: 1,
  messages: Object.assign(Object.create(null), { [BADGE]: badge }),
});

afterEach(() => {
  state.cookie = undefined;
  state.active = ["uk"];
  state.activeFails = false;
  state.catalogs = {};
  state.calls = [];
  vi.restoreAllMocks();
});

describe("getDssRuntime", () => {
  it("defaults to Ukrainian with no cookie and reads only the Ukrainian catalog", async () => {
    const payload = await getDssRuntime();
    expect(payload.locale).toBe("uk");
    expect(payload.sources[BADGE]).toBe("uk");
    expect(state.calls).toContain("catalog:uk");
  });

  it("uses an active locale from the cookie and keeps the message's own source", async () => {
    state.cookie = "en";
    state.active = ["uk", "en"];
    state.catalogs = {
      en: snap("en", "Default"),
      uk: snap("uk", "Основна (опубліковано)"),
    };
    const payload = await getDssRuntime();
    expect(payload.locale).toBe("en");
    expect(payload.sources[BADGE]).toBe("en");
  });

  it("falls back to Ukrainian for a deactivated or invalid cookie", async () => {
    state.cookie = "de";
    state.active = ["uk", "en"];
    expect((await getDssRuntime()).locale).toBe("uk");
    state.cookie = "../../etc";
    expect((await getDssRuntime()).locale).toBe("uk");
  });

  it("falls back to Ukrainian when the active list is unavailable", async () => {
    state.cookie = "en";
    state.activeFails = true;
    expect((await getDssRuntime()).locale).toBe("uk");
  });

  it("logs the error kind only, never translation text", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    state.cookie = "en";
    state.active = ["uk", "en"];
    state.catalogs = { uk: snap("uk", "Секретний текст") };
    await getDssRuntime();
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain("[i18n]");
    expect(logged).not.toContain("Секретний текст");
  });
});
