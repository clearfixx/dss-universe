import { describe, expect, it } from "vitest";

import {
  dayKey,
  formatCalendarMonth,
  groupByDay,
  monthWeeks,
  parseCalendarMonth,
  publicationMoment,
  type CalendarItem,
} from "./news-calendar";

const base = {
  title: "T",
  publishedAt: null,
  displayPublishedAt: null,
  scheduledFor: null,
};

describe("publication calendar", () => {
  it("uses the schedule for drafts and the live time for published news", () => {
    const scheduled: CalendarItem = {
      ...base,
      id: "a",
      status: "SCHEDULED",
      scheduledFor: "2026-12-10T09:00:00.000Z",
    };
    const live: CalendarItem = {
      ...base,
      id: "b",
      status: "PUBLISHED",
      publishedAt: "2026-12-01T10:00:00.000Z",
      displayPublishedAt: "2026-12-02T10:00:00.000Z",
    };
    expect(publicationMoment(scheduled)?.toISOString()).toBe(
      "2026-12-10T09:00:00.000Z",
    );
    expect(publicationMoment(live)?.toISOString()).toBe(
      "2026-12-02T10:00:00.000Z",
    );
    expect(
      publicationMoment({ ...base, id: "c", status: "DRAFT" }),
    ).toBeNull();
  });

  it("builds Monday-first weeks that cover every day of the month", () => {
    // December 2026 starts on a Tuesday.
    const weeks = monthWeeks(2026, 11);
    const days = weeks.flat().filter((cell): cell is Date => cell !== null);
    expect(days).toHaveLength(31);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toBeNull();
    expect(weeks[0][1]?.getDate()).toBe(1);
  });

  it("parses the month from the URL and falls back to now", () => {
    const now = new Date(2026, 11, 2);
    expect(parseCalendarMonth("2027-03", now)).toEqual({ year: 2027, month: 2 });
    expect(parseCalendarMonth("2027-13", now)).toEqual({ year: 2026, month: 11 });
    expect(formatCalendarMonth(2027, 2)).toBe("2027-03");
  });

  it("groups items by local day in time order", () => {
    const first: CalendarItem = {
      ...base,
      id: "late",
      status: "SCHEDULED",
      scheduledFor: new Date(2026, 11, 5, 18).toISOString(),
    };
    const second: CalendarItem = {
      ...base,
      id: "early",
      status: "SCHEDULED",
      scheduledFor: new Date(2026, 11, 5, 8).toISOString(),
    };
    const groups = groupByDay([first, second]);
    const day = groups.get(dayKey(new Date(2026, 11, 5)));
    expect(day?.map((entry) => entry.item.id)).toEqual(["early", "late"]);
  });
});
