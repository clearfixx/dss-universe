import type { HistoryPageView } from "@/features/localization-center/localization-center-model";

/** Append-only translation history, read-only (LOC-04G G5). */
export function HistoryTable({ page }: { page: HistoryPageView }) {
  if (page.items.length === 0) {
    return <p className="text-sm text-muted-foreground">Записів історії за цими фільтрами немає.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-card">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Історія змін перекладів</caption>
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2">Час</th>
            <th scope="col" className="px-3 py-2">Ключ</th>
            <th scope="col" className="px-3 py-2">Мова</th>
            <th scope="col" className="px-3 py-2">Дія</th>
            <th scope="col" className="px-3 py-2">Було</th>
            <th scope="col" className="px-3 py-2">Стало</th>
            <th scope="col" className="px-3 py-2">Версія джерела</th>
            <th scope="col" className="px-3 py-2">Виконавець</th>
          </tr>
        </thead>
        <tbody>
          {page.items.map((entry) => (
            <tr key={entry.id} className="border-t border-border align-top">
              <td className="whitespace-nowrap px-3 py-2 text-xs">{new Date(entry.createdAt).toLocaleString("uk-UA")}</td>
              <td className="px-3 py-2 font-mono text-xs">{entry.keyCode}</td>
              <td className="px-3 py-2 text-xs">{entry.languageCode}</td>
              <td className="px-3 py-2 text-xs">{entry.action}</td>
              <td className="max-w-[200px] truncate px-3 py-2">{entry.previousValue ?? "—"}</td>
              <td className="max-w-[200px] truncate px-3 py-2">{entry.newValue ?? "—"}</td>
              <td className="px-3 py-2 text-xs tabular-nums">{entry.sourceVersion}</td>
              <td className="px-3 py-2 font-mono text-xs">{entry.actorId}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 py-2 text-xs text-muted-foreground">Сторінка {page.page}, всього {page.total}.</p>
    </div>
  );
}
