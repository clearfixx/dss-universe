import Link from "next/link";

import { DesignScope } from "@/components/ui/design-scope";

import {
  dayKey,
  formatCalendarMonth,
  groupByDay,
  monthWeeks,
  type CalendarItem,
} from "./news-calendar";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];
const timeFormat = new Intl.DateTimeFormat("uk-UA", {
  hour: "2-digit",
  minute: "2-digit",
});

/** Publication calendar: scheduled and published News by their live day. */
export function NewsroomCalendar<T extends CalendarItem>({
  items,
  year,
  month,
  now,
}: {
  items: readonly T[];
  year: number;
  month: number;
  now: Date;
}) {
  const groups = groupByDay(items);
  const weeks = monthWeeks(year, month);
  const title = new Intl.DateTimeFormat("uk-UA", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));
  const previous = new Date(year, month - 1, 1);
  const next = new Date(year, month + 1, 1);
  const today = dayKey(now);

  return (
    <DesignScope revision="kanagawa" className="space-y-4">
      <section
        aria-label="Календар публікацій"
        className="space-y-4 rounded-card border border-border bg-card p-4 sm:p-6"
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-2xl font-semibold capitalize">
            {title}
          </h2>
          <nav className="flex flex-wrap gap-2 text-sm" aria-label="Місяці">
            <Link
              href={`/newsroom?month=${formatCalendarMonth(previous.getFullYear(), previous.getMonth())}`}
              className="rounded-md border border-border px-3 py-1.5 hover:bg-secondary"
            >
              ← Попередній
            </Link>
            <Link
              href="/newsroom"
              className="rounded-md border border-border px-3 py-1.5 hover:bg-secondary"
            >
              Сьогодні
            </Link>
            <Link
              href={`/newsroom?month=${formatCalendarMonth(next.getFullYear(), next.getMonth())}`}
              className="rounded-md border border-border px-3 py-1.5 hover:bg-secondary"
            >
              Наступний →
            </Link>
          </nav>
        </header>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border border-border bg-border text-sm">
          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              className="bg-muted px-2 py-1 text-center text-xs font-medium text-muted-foreground"
            >
              {weekday}
            </div>
          ))}
          {weeks.flat().map((day, index) => {
            if (!day) {
              return <div key={`empty-${index}`} className="min-h-24 bg-muted/40" />;
            }
            const entries = groups.get(dayKey(day)) ?? [];
            const isToday = dayKey(day) === today;
            return (
              <div
                key={dayKey(day)}
                className={`min-h-24 space-y-1 bg-card p-1.5 ${isToday ? "ring-1 ring-inset ring-link" : ""}`}
              >
                <span
                  className={`text-xs ${isToday ? "font-semibold text-link" : "text-muted-foreground"}`}
                >
                  {day.getDate()}
                </span>
                {entries.map(({ item, moment }) => (
                  <Link
                    key={item.id}
                    href={`/newsroom/${item.id}`}
                    className="block truncate rounded px-1 py-0.5 text-xs hover:bg-secondary"
                    title={item.title}
                  >
                    <span className="text-muted-foreground">
                      {timeFormat.format(moment)}
                    </span>{" "}
                    {item.title}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </section>
    </DesignScope>
  );
}
