import { describe, expect, it } from "vitest";

import {
  elevationErrorMessage,
  lockReasonMessage,
} from "./admin-elevation-messages";

describe("admin elevation messages", () => {
  it("maps each server error code to a specific message", () => {
    expect(elevationErrorMessage("INVALID_PASSWORD")).toBe("Пароль невірний.");
    expect(elevationErrorMessage("RATE_LIMITED")).toMatch(/Забагато/);
  });

  it("falls back to the unavailable message for unknown or missing codes", () => {
    expect(elevationErrorMessage(null)).toBe(elevationErrorMessage("SERVICE_UNAVAILABLE"));
    expect(elevationErrorMessage("SOMETHING_ELSE")).toBe(elevationErrorMessage("SERVICE_UNAVAILABLE"));
  });

  it("explains idle, absolute, manual and authority lock reasons", () => {
    expect(lockReasonMessage("IDLE")).toMatch(/бездіяльн/);
    expect(lockReasonMessage("ABSOLUTE")).toMatch(/вичерпано/);
    expect(lockReasonMessage("MANUAL")).toMatch(/заблоковано/);
    expect(lockReasonMessage("AUTHORITY_CHANGED")).toMatch(/Права змінено/);
    expect(lockReasonMessage(null)).toBeNull();
  });
});
