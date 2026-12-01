// One-off: reshapes the trash page and table around the new lifecycle.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/web/src/", import.meta.url);
function patch(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(url, crlf ? text.replaceAll("\n", "\r\n") : text);
}

patch("features/forum/forum-data.ts", [
  [
    `/** The forum topic linked to a news article as its discussion (P1 A12). */`,
    `/** Runs a moderator-only query; guests and members get "DENIED". */
async function moderatorQuery<T>(read: () => Promise<T>) {
  if (!(await hasSession())) return "DENIED" as const;
  try {
    return await read();
  } catch (error) {
    const code = toForumError(error).code;
    if (code === "ACCESS_DENIED" || code === "NOT_SIGNED_IN") {
      return "DENIED" as const;
    }
    if (code === "NOT_FOUND") return "OUT_OF_SCOPE" as const;
    throw error;
  }
}

async function moderatorData<TData, TVariables extends object>(
  document: TypedDocumentNode<TData, TVariables>,
  variables: TVariables,
): Promise<TData> {
  const result = await getClient().query({
    query: document as TypedDocumentNode<TData, OperationVariables>,
    variables: variables as OperationVariables,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("FORUM_MODERATION_UNAVAILABLE");
  return result.data as TData;
}

export function loadForumTrashPosts(input: {
  page: number;
  forumId: string | null;
  search: string | null;
}) {
  return moderatorQuery(
    async () =>
      (
        await moderatorData(ForumTrashPostsDocument, {
          ...input,
          limit: FORUM_PAGE_SIZE,
        })
      ).forumTrashPosts,
  );
}

export function loadForumPurgedLog(page: number) {
  return moderatorQuery(
    async () =>
      (
        await moderatorData(ForumPurgedLogDocument, {
          page,
          limit: FORUM_PAGE_SIZE,
        })
      ).forumPurgedLog,
  );
}

export function loadForumTrashRetention() {
  return moderatorQuery(
    async () =>
      (await moderatorData(ForumTrashRetentionDocument, {}))
        .forumTrashRetention,
  );
}

export function loadForumJournal(input: ForumModerationJournalQueryVariables) {
  return moderatorQuery(
    async () =>
      (await moderatorData(ForumModerationJournalDocument, input))
        .forumModerationJournal,
  );
}

export function loadForumJournalSummary() {
  return moderatorQuery(
    async () =>
      (await moderatorData(ForumModerationJournalSummaryDocument, {}))
        .forumModerationJournalSummary,
  );
}

/** The forum topic linked to a news article as its discussion (P1 A12). */`,
  ],
  [
    `  ForumTrashDocument,\n`,
    `  ForumModerationJournalDocument,
  type ForumModerationJournalQueryVariables,
  ForumModerationJournalSummaryDocument,
  ForumPurgedLogDocument,
  ForumTrashDocument,
  ForumTrashPostsDocument,
  ForumTrashRetentionDocument,
`,
  ],
]);

patch("features/forum/forum-trash-table.tsx", [
  [
    ` * ⚠️ Important:
 * The API re-checks moderation for every restore. Permanent deletion (B10)
 * is not offered: purge is reserved to the platform owner (owner decision
 * 2026-11-26) and stays off until the verified owner identity and the
 * backup/retention policy exist.`,
    ` * ⚠️ Important:
 * The API re-checks moderation for every restore. Permanent deletion is
 * offered only to the platform owner (owner decisions 2026-11-26 and
 * 2026-12-01): it erases content and cannot be undone.`,
  ],
  [
    `import { setForumTopicTrashed } from "./forum-actions";`,
    `import { purgeForumTopic, setForumTopicTrashed } from "./forum-actions";`,
  ],
  [
    `import { forumAgo, forumMemberName } from "./forum-format";`,
    `import { forumAgo, forumMemberName } from "./forum-format";
import { REMOVAL_LABELS } from "./forum-removal";
import { ForumPurgeDialog } from "./forum-purge-dialog";
import { retentionDeadline, type ForumRetention } from "./forum-retention";`,
  ],
  [
    `  sections,
}: {
  items: readonly Row[];
  sections: Readonly<Record<string, string>>;
}) {`,
    `  sections,
  retention,
}: {
  items: readonly Row[];
  sections: Readonly<Record<string, string>>;
  retention: ForumRetention;
}) {
  const [purging, setPurging] = useState<readonly string[] | null>(null);`,
  ],
  [
    `      const next = new Set(current);`,
    `      const next = new Set(current);`,
  ],
  [
    `      const result = await setForumTopicTrashed(id, false, PATH);`,
    `      const result = await setForumTopicTrashed(id, null, PATH);`,
  ],
  [
    `                    <span>Автор: {forumMemberName(topic.author)}</span>`,
    `                    <span>Автор: {forumMemberName(topic.author)}</span>
                    {topic.trashReason ? (
                      <span
                        className="rounded-md bg-rose-500/10 px-1.5 text-rose-200"
                        title={topic.trashComment ?? undefined}
                      >
                        {REMOVAL_LABELS[topic.trashReason]}
                      </span>
                    ) : null}
                    {retentionDeadline(topic.trashedAt, retention) ? (
                      <span className="text-amber-300/80">
                        Зберігається до{" "}
                        {retentionDeadline(topic.trashedAt, retention)}
                      </span>
                    ) : null}
                    {topic.trashComment ? (
                      <span className="w-full text-slate-400">
                        «{topic.trashComment}»
                      </span>
                    ) : null}`,
  ],
  [
    `                <button
                  type="button"
                  disabled={pending}
                  onClick={() => restore([topic.id])}
                  title="Відновити"
                  aria-label={\`Відновити «\${topic.title}»\`}
                  className="flex size-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:border-violet-400 disabled:opacity-50"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                </button>`,
    `                <span className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => restore([topic.id])}
                    title="Відновити"
                    aria-label={\`Відновити «\${topic.title}»\`}
                    className="flex size-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:border-violet-400 disabled:opacity-50"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </button>
                  {retention.canManage ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setPurging([topic.id])}
                      title="Видалити остаточно"
                      aria-label={\`Видалити остаточно «\${topic.title}»\`}
                      className="flex size-9 items-center justify-center rounded-lg border border-rose-500/30 text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </span>`,
  ],
  [
    `        <span
          aria-disabled="true"
          title="Лише для власника платформи — з’явиться разом із підтвердженим власником і політикою резервних копій"
          className="inline-flex h-10 cursor-default items-center gap-2 rounded-lg border border-white/[0.07] px-4 text-sm text-slate-500"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Видалити остаточно
        </span>
      </div>`,
    `        {retention.canManage ? (
          <button
            type="button"
            disabled={pending || selected.size === 0}
            onClick={() => setPurging([...selected])}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-500/40 px-4 text-sm font-medium text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Видалити остаточно
          </button>
        ) : (
          <span className="text-xs text-slate-500">
            Остаточно видаляє лише власник платформи.
          </span>
        )}
      </div>
      {purging ? (
        <ForumPurgeDialog
          title={
            purging.length === 1
              ? "Остаточне видалення теми"
              : \`Остаточне видалення тем: \${purging.length}\`
          }
          description="Цю дію неможливо скасувати. Заголовок, усі дописи, історія правок і прив’язки файлів зітруться назавжди. Залишиться лише запис у журналі «Очищено»."
          run={async (reason) => {
            for (const id of purging) {
              const result = await purgeForumTopic(id, reason, PATH);
              if (!result.ok) {
                router.refresh();
                return result;
              }
            }
            setSelected(new Set());
            return { ok: true, data: null };
          }}
          onClose={() => setPurging(null)}
        />
      ) : null}`,
  ],
]);
patch("features/forum/forum-trash-table.tsx", [
  [
    `md:grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_3rem]",`,
    `md:grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_6rem]",`,
  ],
  [
    `grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_3rem] items-center gap-3 border-b`,
    `grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_6rem] items-center gap-3 border-b`,
  ],
  [
    `"grid grid-cols-[2.5rem_minmax(0,1fr)_3rem]`,
    `"grid grid-cols-[2.5rem_minmax(0,1fr)_auto]`,
  ],
]);

const page = "app/community/moderation/trash/page.tsx";
patch(page, [
  [
    ` * ⚠️ Important:
 * Members and guests get the ordinary 404. Posts tab, purged log, reasons
 * and retention have no contract yet and stay «скоро»; permanent deletion
 * waits for the owner's purge policy.`,
    ` * ⚠️ Important:
 * Members and guests get the ordinary 404. Tabs: trashed topics, deleted
 * replies and the log of erased content. The retention period is set in the
 * Command Deck by the platform owner and is off by default.`,
  ],
  [
    `  loadForumCategories,
  loadForumTrash,`,
    `  loadForumCategories,
  loadForumPurgedLog,
  loadForumTrash,
  loadForumTrashPosts,
  loadForumTrashRetention,`,
  ],
  [
    `import { ForumTrashTable } from "@/features/forum/forum-trash-table";`,
    `import { retentionNote } from "@/features/forum/forum-retention";
import { ForumPurgedTable } from "@/features/forum/forum-purged-table";
import { ForumTrashPosts } from "@/features/forum/forum-trash-posts";
import { ForumTrashTable } from "@/features/forum/forum-trash-table";`,
  ],
  [
    `  searchParams: Promise<{ q?: string; forum?: string; page?: string }>;`,
    `  searchParams: Promise<{
    tab?: string;
    q?: string;
    forum?: string;
    page?: string;
  }>;`,
  ],
  [
    `  const [trash, categories] = await Promise.all([
    loadForumTrash({ page, forumId, search: search || null }),
    loadForumCategories(),
  ]);
  if (trash === "DENIED") notFound();`,
    `  const tab =
    query.tab === "posts" || query.tab === "purged" ? query.tab : "topics";
  const filters = { page, forumId, search: search || null };
  // The counters need the first page of the other lists too.
  const first = { page: 1, forumId: null, search: null };
  const [trash, posts, purged, retention, categories] = await Promise.all([
    loadForumTrash(tab === "topics" ? filters : first),
    loadForumTrashPosts(tab === "posts" ? filters : first),
    loadForumPurgedLog(tab === "purged" ? page : 1),
    loadForumTrashRetention(),
    loadForumCategories(),
  ]);
  if (
    trash === "DENIED" ||
    posts === "DENIED" ||
    purged === "DENIED" ||
    retention === "DENIED" ||
    retention === "OUT_OF_SCOPE"
  ) {
    notFound();
  }`,
  ],
  [
    `  const list = trash === "OUT_OF_SCOPE" ? null : trash;`,
    `  const topicList = trash === "OUT_OF_SCOPE" ? null : trash;
  const postList = posts === "OUT_OF_SCOPE" ? null : posts;
  const purgedList = purged === "OUT_OF_SCOPE" ? null : purged;
  const list =
    tab === "posts" ? postList : tab === "purged" ? purgedList : topicList;
  const tabs = [
    { id: "topics", label: "Теми", total: topicList?.total },
    { id: "posts", label: "Дописи", total: postList?.total },
    { id: "purged", label: "Очищено", total: purgedList?.total },
  ] as const;`,
  ],
  [
    `    const params = new URLSearchParams();
    if (search) params.set("q", search);`,
    `    const params = new URLSearchParams();
    if (tab !== "topics") params.set("tab", tab);
    if (search) params.set("q", search);`,
  ],
  [
    `              Видалені теми розділів, які ви модеруєте. Їх можна відновити.`,
    `              Видалені теми та дописи ваших розділів.{" "}
              {retentionNote(retention)}`,
  ],
]);
// Replace the static tab bar with real links.
{
  const url = new URL(page, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  const text = raw.replaceAll("\r\n", "\n");
  const start = text.indexOf(`        <nav\n          aria-label="Кошик"`);
  const end = text.indexOf("        <form\n", start);
  const bodyStart = text.indexOf("        {!list ? (", end);
  const bodyEnd = text.indexOf("        {list && pages > 1 ? (", bodyStart);
  if (start < 0 || end < 0 || bodyStart < 0 || bodyEnd < 0) {
    throw new Error("trash page layout changed");
  }
  const nav = `        <nav
          aria-label="Кошик"
          className="flex items-center overflow-x-auto border-b border-white/[0.07]"
        >
          {tabs.map((item) => (
            <Link
              key={item.id}
              href={item.id === "topics" ? PATH : \`\${PATH}?tab=\${item.id}\`}
              aria-current={item.id === tab ? "page" : undefined}
              className={\`relative inline-flex h-11 shrink-0 items-center gap-2 px-4 text-sm \${
                item.id === tab
                  ? "font-semibold text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-violet-500"
                  : "text-slate-400 hover:text-white"
              }\`}
            >
              {item.label}
              <span className="rounded-md bg-white/[0.07] px-1.5 text-xs">
                {forumCount(item.total ?? 0)}
              </span>
            </Link>
          ))}
          <Link
            href="/community/moderation/journal"
            className="ml-auto inline-flex h-11 shrink-0 items-center px-4 text-sm text-violet-300 hover:underline"
          >
            Журнал дій
          </Link>
        </nav>

`;
  let form = text.slice(end, bodyStart);
  form = form.replace(
    `          className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_16rem_auto]"
        >\n`,
    `          className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_16rem_auto]"
        >
          {tab === "posts" ? (
            <input type="hidden" name="tab" value="posts" />
          ) : null}\n`,
  );
  // The erased log has nothing left to search.
  form = `        {tab === "purged" ? null : (\n${form.trimEnd()}\n        )}\n\n`;
  const body = `        {!list ? (
          <div className="rounded-xl border border-white/[0.07] bg-card">
            <ForumStatePanel icon={<Trash2 />} title="Немає доступу до розділу">
              Ви не модеруєте цей розділ. Оберіть інший або «Усі розділи».
            </ForumStatePanel>
          </div>
        ) : list.items.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-card">
            <ForumStatePanel
              icon={<Trash2 />}
              title={
                filtered
                  ? "Нічого не знайдено"
                  : tab === "purged"
                    ? "Нічого не очищено"
                    : "Кошик порожній"
              }
            >
              {filtered
                ? "Змініть пошук або розділ."
                : tab === "purged"
                  ? "Тут з’являтиметься те, що видалено остаточно."
                  : tab === "posts"
                    ? "Видалені відповіді ваших розділів з’являться тут."
                    : "Видалені теми ваших розділів з’являться тут."}
            </ForumStatePanel>
          </div>
        ) : tab === "posts" && postList ? (
          <ForumTrashPosts
            items={postList.items}
            sections={sections}
            retention={retention}
          />
        ) : tab === "purged" && purgedList ? (
          <ForumPurgedTable items={purgedList.items} sections={sections} />
        ) : topicList ? (
          <ForumTrashTable
            items={topicList.items}
            sections={sections}
            retention={retention}
          />
        ) : null}

`;
  const next =
    text.slice(0, start) + nav + form + body + text.slice(bodyEnd);
  writeFileSync(url, crlf ? next.replaceAll("\n", "\r\n") : next);
}
console.log("trash page rebuilt");
