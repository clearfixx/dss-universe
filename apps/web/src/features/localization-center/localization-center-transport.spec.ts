import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const cookieStore = { get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

const graphql = vi.fn();
vi.mock("@/features/admin-elevation/admin-graphql", () => ({
  adminGraphql: (...args: unknown[]) => graphql(...args),
}));

import { callLocalizationAdmin } from "./localization-center-transport";
import { CSRF_QUERY } from "./localization-center-operations";

const LIST = "query List { adminLocalizationLanguages { code } }";

describe("Localization Center transport", () => {
  beforeEach(() => {
    graphql.mockReset();
    cookieStore.get.mockReset();
    cookieStore.get.mockReturnValue({ value: "session-token" });
  });

  it("denies without a main session and makes no API call", async () => {
    cookieStore.get.mockReturnValue(undefined);
    const result = await callLocalizationAdmin(LIST);
    expect(result).toEqual({ ok: false, failure: { kind: "unauthenticated" } });
    expect(graphql).not.toHaveBeenCalled();
  });

  it("fetches a CSRF token before a read and sends it in the header", async () => {
    graphql
      .mockResolvedValueOnce({ ok: true, data: { adminCsrfToken: { token: "csrf-1" } } })
      .mockResolvedValueOnce({ ok: true, data: { adminLocalizationLanguages: [{ code: "uk" }] } });

    const result = await callLocalizationAdmin(LIST);

    expect(result).toEqual({ ok: true, data: { adminLocalizationLanguages: [{ code: "uk" }] } });
    expect(graphql.mock.calls[0]?.[1]).toBe(CSRF_QUERY);
    expect(graphql.mock.calls[1]?.[1]).toBe(LIST);
    expect(graphql.mock.calls[1]?.[3]).toEqual({ "x-dss-admin-csrf": "csrf-1" });
  });

  it("never runs the protected operation when the CSRF step is denied", async () => {
    graphql.mockResolvedValueOnce({ ok: false, code: "ADMIN_ELEVATION_REQUIRED" });
    const result = await callLocalizationAdmin(LIST);
    expect(result).toEqual({
      ok: false,
      failure: { kind: "denied", code: "ADMIN_ELEVATION_REQUIRED" },
    });
    expect(graphql).toHaveBeenCalledTimes(1);
  });

  it("fails closed when the CSRF step is unavailable", async () => {
    graphql.mockResolvedValueOnce({ ok: false, code: "SERVICE_UNAVAILABLE" });
    const result = await callLocalizationAdmin(LIST);
    expect(result).toEqual({ ok: false, failure: { kind: "unavailable" } });
    expect(graphql).toHaveBeenCalledTimes(1);
  });

  it("passes allowlisted conflict details through to the editor", async () => {
    graphql
      .mockResolvedValueOnce({ ok: true, data: { adminCsrfToken: { token: "csrf-2" } } })
      .mockResolvedValueOnce({
        ok: false,
        code: "CONFLICT",
        details: { reason: "STALE_VERSION", currentVersion: 5, currentGenerationId: "gen-9" },
      });

    const result = await callLocalizationAdmin(LIST);

    expect(result).toEqual({
      ok: false,
      failure: {
        kind: "conflict",
        reason: "STALE_VERSION",
        currentVersion: 5,
        currentGenerationId: "gen-9",
      },
    });
  });
});
