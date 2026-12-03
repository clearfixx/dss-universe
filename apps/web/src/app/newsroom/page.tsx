import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { ErrorState } from "@/components/states/async-states";
import { parseCalendarMonth } from "@/features/newsroom/news-calendar";
import {
  loadEditorialNews,
  loadNewsCalendar,
} from "@/features/newsroom/newsroom-data";
import { NewsroomCalendar } from "@/features/newsroom/newsroom-calendar";
import { NewsroomList } from "@/features/newsroom/newsroom-list";

export default async function NewsroomPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;
  const now = new Date();
  const { year, month: monthIndex } = parseCalendarMonth(month, now);
  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 1);
  const [page, calendarItems] = await Promise.all([
    loadEditorialNews().catch(() => null),
    loadNewsCalendar(monthStart, monthEnd),
  ]);
  return (
    <DssApplicationShell>
      {page ? (
        <div className="mx-auto max-w-6xl space-y-6">
          <NewsroomCalendar
            items={calendarItems}
            year={year}
            month={monthIndex}
            now={now}
          />
          <NewsroomList page={page} />
        </div>
      ) : (
        <ErrorState
          title="Newsroom недоступний"
          description="Увійдіть, щоб створювати новини та працювати з редакційною чергою."
        />
      )}
    </DssApplicationShell>
  );
}
