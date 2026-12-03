import { describe, expect, it } from "vitest";

import { toDateTimeInputValue } from "./news-datetime";

describe("toDateTimeInputValue", () => {
  it("formats a local date as a datetime-local value", () => {
    expect(toDateTimeInputValue(new Date(2026, 11, 2, 9, 5))).toBe(
      "2026-12-02T09:05",
    );
  });
});
