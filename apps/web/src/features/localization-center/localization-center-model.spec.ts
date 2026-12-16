import { describe, expect, it } from "vitest";

import { classifyFailure, conflictAction } from "./localization-center-model";

describe("Localization Center failure classification", () => {
  it("separates authentication from authorisation", () => {
    expect(classifyFailure("UNAUTHENTICATED")).toEqual({ kind: "unauthenticated" });
    expect(classifyFailure("FORBIDDEN")).toEqual({ kind: "denied", code: "FORBIDDEN" });
    expect(classifyFailure("ACCESS_DENIED")).toEqual({ kind: "denied", code: "FORBIDDEN" });
    expect(classifyFailure("ADMIN_ELEVATION_REQUIRED")).toEqual({
      kind: "denied",
      code: "ADMIN_ELEVATION_REQUIRED",
    });
  });

  it("keeps validation errors apart from conflicts and outages", () => {
    expect(classifyFailure("BAD_USER_INPUT")).toEqual({ kind: "validation" });
    expect(classifyFailure("INVALID_INPUT")).toEqual({ kind: "validation" });
  });

  it("returns each concurrency reason with the current server state", () => {
    expect(
      classifyFailure("CONFLICT", {
        reason: "STALE_VERSION",
        currentVersion: 4,
        currentGenerationId: "gen-1",
      }),
    ).toEqual({
      kind: "conflict",
      reason: "STALE_VERSION",
      currentVersion: 4,
      currentGenerationId: "gen-1",
    });
    expect(
      classifyFailure("CONFLICT", { reason: "SOURCE_CHANGED", currentSourceVersion: 3 }),
    ).toEqual({ kind: "conflict", reason: "SOURCE_CHANGED", currentSourceVersion: 3 });
    for (const reason of ["GENERATION_CHANGED", "RECORD_DELETED", "ALREADY_EXISTS"]) {
      expect(classifyFailure("CONFLICT", { reason })).toMatchObject({
        kind: "conflict",
        reason,
      });
    }
  });

  it("marks a conflict without a known reason as UNKNOWN instead of guessing", () => {
    expect(classifyFailure("CONFLICT")).toEqual({ kind: "conflict", reason: "UNKNOWN" });
    expect(classifyFailure("CONFLICT", { reason: "something-else" })).toEqual({
      kind: "conflict",
      reason: "UNKNOWN",
    });
  });

  it("fails closed for outages and unknown codes", () => {
    expect(classifyFailure("SERVICE_UNAVAILABLE")).toEqual({ kind: "unavailable" });
    expect(classifyFailure("INTERNAL_SERVER_ERROR")).toEqual({ kind: "unavailable" });
    expect(classifyFailure("SOMETHING_NEW")).toEqual({ kind: "unavailable" });
  });

  it("ignores malformed conflict details rather than trusting them", () => {
    expect(
      classifyFailure("CONFLICT", {
        reason: "STALE_VERSION",
        currentVersion: "not-a-number",
        currentGenerationId: 42,
      }),
    ).toEqual({ kind: "conflict", reason: "STALE_VERSION" });
  });
});

describe("conflict follow-up action", () => {
  it("requires a source review after SOURCE_CHANGED, never a silent FRESH", () => {
    expect(conflictAction("SOURCE_CHANGED")).toBe("REVIEW_SOURCE");
  });

  it("reloads the record when its generation changed or it was deleted", () => {
    expect(conflictAction("GENERATION_CHANGED")).toBe("RELOAD_RECORD");
    expect(conflictAction("RECORD_DELETED")).toBe("RELOAD_RECORD");
  });

  it("compares the draft with the server after a stale version", () => {
    expect(conflictAction("STALE_VERSION")).toBe("COMPARE_WITH_SERVER");
  });

  it("does not offer a save action for a retired key", () => {
    expect(conflictAction("KEY_RETIRED")).toBe("NONE");
  });

  it("does not invent an action for an unknown or already-exists conflict", () => {
    expect(conflictAction("UNKNOWN")).toBe("NONE");
    expect(conflictAction("ALREADY_EXISTS")).toBe("NONE");
  });
});
