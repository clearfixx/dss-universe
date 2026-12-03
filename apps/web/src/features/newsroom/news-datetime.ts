/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Newsroom
 * 📄 File: apps/web/src/features/newsroom/news-datetime.ts
 *
 * 🎯 Purpose:
 * Converts between a Date and the local value of datetime-local inputs.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

const pad = (value: number) => String(value).padStart(2, "0");

/** Local "YYYY-MM-DDTHH:mm" value for a datetime-local input. */
export function toDateTimeInputValue(date: Date): string {
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
