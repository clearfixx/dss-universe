import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { DesignScope } from "@/components/ui/design-scope";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/feedback";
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
        <DesignScope revision="kanagawa" className="mx-auto max-w-6xl">
          <Alert variant="warning" role="alert">
            <AlertTitle>Newsroom недоступний</AlertTitle>
            <AlertDescription>Увійдіть, щоб створювати новини та працювати з редакційною чергою.</AlertDescription>
          </Alert>
        </DesignScope>
      )}
    </DssApplicationShell>
  );
}
