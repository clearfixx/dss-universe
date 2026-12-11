// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  activeLocales: ["uk"] as string[],
  // locale -> snapshot, or "fail" to simulate an unavailable catalog
  catalogs: {} as Record<string, unknown>,
  activeFails: false,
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
      if (state.activeFails) throw new Error("registry down");
      return state.activeLocales;
    },
    catalog: async (locale: string) => {
      const value = state.catalogs[locale];
      if (value === undefined || value === "fail") {
        throw new Error("catalog down");
      }
      return value;
    },
  }),
}));

vi.mock("next-intl/server", () => ({
  getRequestConfig: (fn: unknown) => fn,
}));

import requestConfig from "./request";

type Config = {
  locale: string;
  messages: Record<string, unknown>;
  timeZone: string;
};

async function load(): Promise<Config> {
  return (await (
    requestConfig as unknown as () => Promise<Config>
  )()) as Config;
}

const UK_BADGE = "Основна";

function snapshot(locale: string, badge: string) {
  return {
    locale,
    version: 1,
    messages: { "locale.default.badge": badge },
  };
}

afterEach(() => {
  state.cookie = undefined;
  state.activeLocales = ["uk"];
  state.catalogs = {};
  state.activeFails = false;
  vi.restoreAllMocks();
});

describe("request configuration", () => {
  it("defaults to Ukrainian with no cookie", async () => {
    const config = await load();
    expect(config.locale).toBe("uk");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: UK_BADGE } },
    });
  });

  it("prefers the selected locale's published value", async () => {
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.catalogs = {
      en: snapshot("en", "Default"),
      uk: snapshot("uk", "Основна (опубліковано)"),
    };
    const config = await load();
    expect(config.locale).toBe("en");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Default" } },
    });
  });

  it("uses the published Ukrainian value when the selected locale has none", async () => {
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.catalogs = {
      en: { locale: "en", version: 1, messages: {} },
      uk: snapshot("uk", "Основна (опубліковано)"),
    };
    const config = await load();
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Основна (опубліковано)" } },
    });
  });

  it("falls back to Ukrainian for a disabled locale in the cookie", async () => {
    state.cookie = "de";
    state.activeLocales = ["uk", "en"];
    expect((await load()).locale).toBe("uk");
  });

  it("falls back to Ukrainian for an invalid cookie", async () => {
    state.cookie = "../../etc";
    state.activeLocales = ["uk", "en"];
    expect((await load()).locale).toBe("uk");
  });

  it("uses the Ukrainian fallback when the selected catalog read fails", async () => {
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.catalogs = { en: "fail", uk: "fail" };
    const config = await load();
    expect(config.locale).toBe("en");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: UK_BADGE } },
    });
  });

  it("falls back to Ukrainian when the active locale registry fails", async () => {
    state.cookie = "en";
    state.activeFails = true;
    expect((await load()).locale).toBe("uk");
  });

  it("logs the error name only, never translation text", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.catalogs = { en: "fail", uk: snapshot("uk", "Секретний текст") };
    await load();
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain("[i18n]");
    expect(logged).not.toContain("Секретний текст");
  });

  it("pins the display time zone for SSR/hydration consistency", async () => {
    expect((await load()).timeZone).toBe("UTC");
  });
});
