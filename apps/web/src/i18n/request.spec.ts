// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ locale: "uk" }));

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getRequestConfig: (fn: unknown) => fn }));
vi.mock("./dss-runtime.server", () => ({
  getDssRuntime: async () => ({
    locale: state.locale,
    timeZone: "UTC",
    partitions: {},
    sources: {},
  }),
}));

import requestConfig from "./request";

describe("request configuration", () => {
  it("carries the resolved locale and the pinned UTC time zone, with no duplicated messages", async () => {
    state.locale = "en";
    const config = await (
      requestConfig as unknown as () => Promise<Record<string, unknown>>
    )();
    expect(config).toEqual({ locale: "en", messages: {}, timeZone: "UTC" });
  });
});
