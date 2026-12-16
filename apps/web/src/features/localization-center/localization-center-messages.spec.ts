import { describe, expect, it } from "vitest";

import { failureMessage } from "./localization-center-messages";

describe("localization failure messages", () => {
  it("asks for elevation only when elevation is the cause", () => {
    expect(failureMessage({ kind: "denied", code: "ADMIN_ELEVATION_REQUIRED" })).toMatch(/підтвердження/);
    expect(failureMessage({ kind: "denied", code: "FORBIDDEN" })).toMatch(/Недостатньо прав/);
  });

  it("never reveals the unavailable cause in detail", () => {
    const message = failureMessage({ kind: "unavailable" });
    expect(message).toMatch(/тимчасово недоступний/);
    expect(message).not.toMatch(/SERVICE|GraphQL|token|stack/i);
  });

  it("tells the editor what to do for each conflict", () => {
    expect(failureMessage({ kind: "conflict", reason: "SOURCE_CHANGED" })).toMatch(/джерело/);
    expect(failureMessage({ kind: "conflict", reason: "STALE_VERSION" })).toMatch(/Оновіть/);
    expect(failureMessage({ kind: "conflict", reason: "UNKNOWN" })).toMatch(/Оновіть/);
  });
});
