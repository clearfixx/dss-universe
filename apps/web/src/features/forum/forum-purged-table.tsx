/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-purged-table.tsx
 *
 * 🎯 Purpose:
 * «Очищено» tab of the trash: what was erased, by whom and why. There is
 * nothing to open: the content is gone.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumPurgedPage } from "./forum-data";
import { forumMemberName, forumWhen } from "./forum-format";

export function ForumPurgedTable({
  items,
  sections,
}: {
  items: ForumPurgedPage["items"];
  sections: Readonly<Record<string, string>>;
}) {
  return (
    <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-card">
      {items.map((entry) => (
        <li key={`${entry.kind}-${entry.id}`} className="px-4 py-3">
          <p className="font-medium text-white">
            {entry.kind === "TOPIC"
              ? "Тему очищено"
              : `Допис #${entry.postNumber} очищено`}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
            <span>{sections[entry.forumId] ?? "Розділ"}</span>
            <span>
              {entry.purgedBy ? forumMemberName(entry.purgedBy) : "невідомо"},{" "}
              {forumWhen(entry.purgedAt)}
            </span>
            {entry.reason ? <span>Причина: {entry.reason}</span> : null}
          </p>
        </li>
      ))}
    </ul>
  );
}
