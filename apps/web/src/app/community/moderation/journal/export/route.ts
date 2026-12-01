/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/app/community/moderation/journal/export/route.ts
 *
 * 🎯 Purpose:
 * CSV export of the moderation journal with the current filters.
 *
 * ⚠️ Important:
 * The API decides the scope; non-moderators get 404. At most 5000 newest
 * rows are exported.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  loadForumCategories,
  loadForumJournal,
} from "@/features/forum/forum-data";
import {
  journalCsv,
  journalFilters,
} from "@/features/forum/forum-journal-model";
import { forumSectionNames } from "@/features/forum/forum-section-names";

const BATCH = 500;
const MAX_BATCHES = 10;

export async function GET(request: Request) {
  const filters = journalFilters(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const entries = [];
  for (let page = 1; page <= MAX_BATCHES; page++) {
    const result = await loadForumJournal({ ...filters, page, limit: BATCH });
    if (result === "DENIED" || result === "OUT_OF_SCOPE") {
      return new Response("Not found", { status: 404 });
    }
    entries.push(...result.items);
    if (entries.length >= result.total || !result.items.length) break;
  }
  const { names } = forumSectionNames(await loadForumCategories());
  return new Response(journalCsv(entries, names), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition":
        'attachment; filename="forum-moderation-journal.csv"',
      "cache-control": "no-store",
    },
  });
}
