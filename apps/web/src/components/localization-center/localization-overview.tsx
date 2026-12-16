import { LanguageFlag } from "./language-flag";
import type { OverviewCounts } from "@/features/localization-center/localization-overview-model";
import type { OverviewSummary } from "@/features/localization-center/localization-overview-model";

function Kpi({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-card border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function LocalizationOverview({
  counts,
  summary,
}: {
  counts: OverviewCounts;
  summary: OverviewSummary;
}) {
  return (
    <div className="space-y-6">
      <section aria-label="Ключові показники" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Мови" value={counts.languageTotal} hint={`Активних: ${counts.activeLanguageTotal}`} />
        <Kpi label="Живі ключі" value={counts.liveKeyTotal} hint={`Пристаріли: ${counts.retiredKeyTotal}`} />
        <Kpi label="SYSTEM" value={counts.systemKeyTotal} />
        <Kpi label="CUSTOM" value={counts.customKeyTotal} />
      </section>

      <section aria-labelledby="progress-title" className="rounded-card border border-border bg-card p-5">
        <h2 id="progress-title" className="text-base font-semibold">Прогрес мов</h2>
        {summary.sourceLanguage ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Джерело: {summary.sourceLanguage.name}. Вихідна мова не вважається неперекладеною.
          </p>
        ) : null}
        {summary.progress.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Цільових мов ще немає.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {summary.progress.map((row) => (
              <li key={row.code} className="flex items-center gap-3 py-3">
                <LanguageFlag code={row.code} />
                <span className="w-40 truncate text-sm">{row.name}</span>
                <span className="w-28 text-xs text-muted-foreground">
                  {row.isActive ? "Активна" : "Неактивна"}
                </span>
                <div className="flex-1">
                  {row.effectivePercent === null ? (
                    <span className="text-xs text-muted-foreground">Немає ключів для розрахунку</span>
                  ) : (
                    <div
                      role="progressbar"
                      aria-label={`Покриття: ${row.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={row.effectivePercent}
                      className="h-2 w-full rounded-full bg-muted"
                    >
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${row.effectivePercent}%` }} />
                    </div>
                  )}
                </div>
                <span className="w-16 text-right text-sm tabular-nums">
                  {row.effectivePercent === null ? "—" : `${row.effectivePercent}%`}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Редакторське покриття недоступне: API ще не має робочого процесу перевірки.
        </p>
      </section>

      <section aria-labelledby="activity-title" className="rounded-card border border-border bg-card p-5">
        <h2 id="activity-title" className="text-base font-semibold">Активність перекладів</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Графік активності ще не підключено: він потребує захищеного агрегатного контракту історії.
          Нульових значень замість відсутніх даних не показуємо.
        </p>
      </section>

      <section aria-labelledby="ai-title" className="rounded-card border border-dashed border-border bg-card p-5">
        <h2 id="ai-title" className="text-base font-semibold">AI-переклад</h2>
        <p className="mt-2 text-sm text-muted-foreground">Автоматичний переклад з&apos;явиться пізніше.</p>
        <button
          type="button"
          disabled
          title="Скоро"
          className="mt-4 cursor-not-allowed rounded-md border border-border px-4 py-2 text-sm text-muted-foreground"
        >
          Почати
        </button>
      </section>
    </div>
  );
}
