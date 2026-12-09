// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  activeLocales: ["uk"] as readonly string[],
  published: {} as unknown,
  activeFails: false,
  publishedFails: false,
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
  loadActiveLocales: async () => {
    if (state.activeFails) throw new Error("registry down");
    return state.activeLocales;
  },
  loadPublishedMessages: async () => {
    if (state.publishedFails) throw new Error("catalog down");
    return state.published;
  },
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

afterEach(() => {
  state.cookie = undefined;
  state.activeLocales = ["uk"];
  state.published = {};
  state.activeFails = false;
  state.publishedFails = false;
  vi.restoreAllMocks();
});

describe("request configuration", () => {
  it("defaults to Ukrainian with no cookie", async () => {
    const config = await load();
    expect(config.locale).toBe("uk");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Основна" } },
    });
  });

  it("uses an active locale from the cookie", async () => {
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.published = { "locale.default.badge": "Default" };
    const config = await load();
    expect(config.locale).toBe("en");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Default" } },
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

  it("uses the Ukrainian fallback when the catalog read fails", async () => {
    state.cookie = "en";
    state.activeLocales = ["uk", "en"];
    state.publishedFails = true;
    const config = await load();
    expect(config.locale).toBe("en");
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Основна" } },
    });
  });

  it("falls back to Ukrainian when the active locale registry fails", async () => {
    state.cookie = "en";
    state.activeFails = true;
    expect((await load()).locale).toBe("uk");
  });

  it("uses the Ukrainian text for an invalid published translation and logs keys only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    state.published = { "locale.default.badge": "Основна {" };
    const config = await load();
    expect(config.messages).toMatchObject({
      locale: { default: { badge: "Основна" } },
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).toContain("locale.default.badge");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Основна {");
  });

  it("pins the display time zone for SSR/hydration consistency", async () => {
    expect((await load()).timeZone).toBe("UTC");
  });
});
