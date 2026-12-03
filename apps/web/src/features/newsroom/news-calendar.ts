/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Newsroom
 * 📄 File: apps/web/src/features/newsroom/news-calendar.ts
 *
 * 🎯 Purpose:
 * Month grid and day grouping for the publication calendar.
 *
 * 🧠 Responsibilities:
 * • places a News item on the day it goes live (scheduled or published);
 * • builds Monday-first month weeks in calendar-local days.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export type CalendarItem = {
  id: string;
  title: string;
  status: string;
  scheduledFor: unknown;
  publishedAt: unknown;
  displayPublishedAt: unknown;
};

/** Scheduled moment, or the published one when the article is live. */
export function publicationMoment(item: CalendarItem): Date | null {
  const candidate =
    item.status === "PUBLISHED"
      ? (item.displayPublishedAt ?? item.publishedAt)
      : item.scheduledFor;
  if (!candidate) return null;
  const date = new Date(String(candidate));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "YYYY-MM" from the URL, or the month of `now` when absent or invalid. */
export function parseCalendarMonth(value: string | undefined, now: Date) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? "");
  if (match) return { year: Number(match[1]), month: Number(match[2]) - 1 };
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function formatCalendarMonth(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Monday-first weeks; null marks days outside the month. */
export function monthWeeks(year: number, month: number): Array<Array<Date | null>> {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [
    ...Array.from<Date | null>({ length: offset }).fill(null),
    ...Array.from({ length: days }, (_, index) => new Date(year, month, index + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: Array<Array<Date | null>> = [];
  for (let start = 0; start < cells.length; start += 7) {
    weeks.push(cells.slice(start, start + 7));
  }
  return weeks;
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Items grouped by their local day, earliest first inside each day. */
export function groupByDay<T extends CalendarItem>(items: readonly T[]) {
  const groups = new Map<string, Array<{ item: T; moment: Date }>>();
  for (const item of items) {
    const moment = publicationMoment(item);
    if (!moment) continue;
    const key = dayKey(moment);
    groups.set(key, [...(groups.get(key) ?? []), { item, moment }]);
  }
  for (const entries of groups.values()) {
    entries.sort((left, right) => left.moment.getTime() - right.moment.getTime());
  }
  return groups;
}
