// One-off edit: auto-hidden posts in the web. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const pending = new Map();
function edit(file, pairs) {
  let text =
    pending.get(file) ??
    readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  pending.set(file, text);
}
const api = "apps/api/src/modules/forum/";
const web = "apps/web/src/";

edit(api + "infrastructure/prisma-forum-reports.ts", [
  [
    `    limit: number,
  ): Promise<{ total: number; items: ForumReportedPost[] }> {`,
    `    limit: number,
    autoHiddenOnly = false,
  ): Promise<{ total: number; items: ForumReportedPost[] }> {`,
  ],
  [
    `        post: { state: 'VISIBLE', topic: { state: { not: 'TRASHED' } } },`,
    `        post: {
          state: 'VISIBLE',
          topic: { state: { not: 'TRASHED' } },
          ...(autoHiddenOnly ? { autoHiddenAt: { not: null } } : {}),
        },`,
  ],
]);
edit(api + "presentation/forum-reports.resolver.ts", [
  [
    `    @Args('limit', { type: () => Int, defaultValue: 10 }) limit: number,
  ): Promise<ForumReportQueueModel> {
    const queue = await this.execute(
      this.reports.queue(actor.id, Math.min(MAX_QUEUE, Math.max(1, limit))),
    );`,
    `    @Args('limit', { type: () => Int, defaultValue: 10 }) limit: number,
    @Args('autoHiddenOnly', { type: () => Boolean, defaultValue: false })
    autoHiddenOnly: boolean,
  ): Promise<ForumReportQueueModel> {
    const queue = await this.execute(
      this.reports.queue(
        actor.id,
        Math.min(MAX_QUEUE, Math.max(1, limit)),
        autoHiddenOnly,
      ),
    );`,
  ],
]);
edit("apps/api/test/forum-admin-settings.e2e-spec.ts", [
  [
    `    // A dismissal gives the text back`,
    `    await expect(reports.queue(keeper, 10, true)).resolves.toMatchObject({
      total: 1,
    });

    // A dismissal gives the text back`,
  ],
]);

edit(web + "graphql/operations/forum.graphql", [
  [
    `  state
  documentJson
  replyToNumber`,
    `  state
  documentJson
  autoHidden
  replyToNumber`,
  ],
]);
edit(web + "graphql/operations/forum-reports.graphql", [
  [
    `query ForumReportQueue($limit: Int!) {
  forumReportQueue(limit: $limit) {`,
    `query ForumAutoHideThreshold {
  forumAutoHideThreshold
}

mutation SetForumAutoHideThreshold($threshold: Int!) {
  setForumAutoHideThreshold(threshold: $threshold)
}

query ForumReportQueue($limit: Int!, $autoHiddenOnly: Boolean) {
  forumReportQueue(limit: $limit, autoHiddenOnly: $autoHiddenOnly) {`,
  ],
  [
    `      excerpt
      category`,
    `      excerpt
      autoHidden
      category`,
  ],
]);

edit(web + "features/forum/forum-report-actions.ts", [
  [
    `  DismissForumPostReportsDocument,
`,
    `  DismissForumPostReportsDocument,
  ForumAutoHideThresholdDocument,
  SetForumAutoHideThresholdDocument,
`,
  ],
  [
    `export async function dismissForumPostReports`,
    `/** How many reporters hide a post; null when it cannot be read. */
export async function loadAutoHideThreshold(): Promise<number | null> {
  try {
    const { data } = await getClient().query({
      query: ForumAutoHideThresholdDocument,
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.forumAutoHideThreshold ?? null;
  } catch {
    return null;
  }
}

export async function saveAutoHideThreshold(threshold: number) {
  return forumResult(async () => {
    await getClient().mutate({
      mutation: SetForumAutoHideThresholdDocument,
      variables: { threshold },
      context: await signedIn(),
    });
    revalidatePath("/command-deck/community-hub");
    return true;
  });
}

export async function dismissForumPostReports`,
  ],
]);

edit(web + "features/forum/forum-post-card.tsx", [
  [
    `          {visible && post.documentJson ? (
            <>`,
    `          {post.autoHidden && post.documentJson ? (
            <p className="rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-400/30">
              Приховано за скаргами до перевірки модератором. Текст бачать лише
              автор і модератори.
            </p>
          ) : null}

          {visible && post.documentJson ? (
            <>`,
  ],
  [
    `                post.state === "HIDDEN"
                  ? "bg-violet-500/10`,
    `                post.state === "HIDDEN" || post.autoHidden
                  ? "bg-violet-500/10`,
  ],
  [
    `              {post.state === "HIDDEN" ? (
                <EyeOff`,
    `              {post.state === "HIDDEN" || post.autoHidden ? (
                <EyeOff`,
  ],
  [
    `                  {TOMBSTONE[post.state] ?? "Допис недоступний."}`,
    `                  {post.autoHidden
                    ? "Допис приховано за скаргами до перевірки модератором."
                    : (TOMBSTONE[post.state] ?? "Допис недоступний.")}`,
  ],
  [
    `          {visible ? <ForumSignature`,
    `          {visible && post.documentJson ? <ForumSignature`,
  ],
]);

edit(web + "features/forum/forum-mod-queue.tsx", [
  [
    `          <span className="text-slate-200">{who(item.author)}</span>
          <span>
            · {item.forumTitle} · {item.topicTitle}`,
    `          {item.autoHidden ? (
            <span className="rounded border border-amber-400/50 px-1.5 py-px text-amber-300">
              приховано автоматично
            </span>
          ) : null}
          <span className="text-slate-200">{who(item.author)}</span>
          <span>
            · {item.forumTitle} · {item.topicTitle}`,
  ],
  [
    `          description="Допис лишиться без змін, а відкриті скарги на нього закриються."`,
    `          description={
            item.autoHidden
              ? "Текст знову побачать усі, а відкриті скарги закриються."
              : "Допис лишиться без змін, а відкриті скарги на нього закриються."
          }`,
  ],
  [
    `        <ForumActionDialog
          {...dialog("hide")}`,
    `        {/* A first post is removed only together with its topic. */}
        {item.postNumber === 1 ? null : (
          <ForumActionDialog
            {...dialog("hide")}`,
  ],
  [
    `              Приховати
            </Button>
          )}
        />
`,
    `              Приховати
            </Button>
          )}
          />
        )}
`,
  ],
  [
    `  submissions = null,
}: {`,
    `  submissions = null,
  autoHidden = null,
}: {
  /** Reported posts whose text the reports already hide. */
  autoHidden?: Queue | null;`,
  ],
  [
    `  const [tab, setTab] = useState<"reports" | "premoderation" | "appeals">(
    "reports",
  );`,
    `  const [tab, setTab] = useState<
    "reports" | "autohidden" | "premoderation" | "appeals"
  >("reports");`,
  ],
  [
    `      ? [{ id: "appeals" as const, label: "Апеляції", count: appeals.total }]
      : []),
`,
    `      ? [{ id: "appeals" as const, label: "Апеляції", count: appeals.total }]
      : []),
    ...(autoHidden?.total
      ? [
          {
            id: "autohidden" as const,
            label: "Автоприховано",
            count: autoHidden.total,
          },
        ]
      : []),
`,
  ],
  [
    `      ) : tab === "premoderation" && submissions ? (`,
    `      ) : tab === "autohidden" && autoHidden ? (
        <div role="tabpanel">
          <ul>
            {autoHidden.items.map((item) => (
              <ReportRow key={item.postId} item={item} />
            ))}
          </ul>
        </div>
      ) : tab === "premoderation" && submissions ? (`,
  ],
]);

edit(web + "features/forum/forum-mod-queue.spec.tsx", [
  [
    `      excerpt: "Заробляйте щотижня",
`,
    `      excerpt: "Заробляйте щотижня",
      autoHidden: false,
`,
  ],
  [
    `  it("declines the count in Ukrainian"`,
    `  it("lists auto-hidden posts and keeps a first post unhideable", () => {
    const first = { ...queue.items[0], postNumber: 1, autoHidden: true };
    render(
      <ForumModQueue
        queue={{ total: 0, items: [] }}
        autoHidden={{ total: 1, items: [first] }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Автоприховано/ }));
    expect(screen.getByText("приховано автоматично")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Скарга хибна" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Приховати" })).toBeNull();
  });

  it("declines the count in Ukrainian"`,
  ],
]);

edit(web + "app/command-deck/community-hub/page.tsx", [
  [
    `import { PremoderationCard }`,
    `import { AutoHideCard } from "@/features/command-deck/auto-hide-card";
import { loadAutoHideThreshold } from "@/features/forum/forum-report-actions";
import { PremoderationCard }`,
  ],
  [
    `  return (
    <CommandDeckFrame
      breadcrumbs={[`,
    `  const autoHideThreshold = selected ? null : await loadAutoHideThreshold();

  return (
    <CommandDeckFrame
      breadcrumbs={[`,
  ],
  [
    `        <SignatureSwitch initial={signaturesEnabled} />
      ) : null}
`,
    `        <SignatureSwitch initial={signaturesEnabled} />
      ) : null}
      {autoHideThreshold !== null ? (
        <AutoHideCard initial={autoHideThreshold} />
      ) : null}
`,
  ],
]);

for (const [path, text] of pending) writeFileSync(path, text);

writeFileSync(
  web + "features/command-deck/auto-hide-card.tsx",
  `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/auto-hide-card.tsx
 *
 * 🎯 Purpose:
 * How many different members' reports hide a forum post (owner
 * 2026-11-30); 0 turns auto-hiding off.
 *
 * ⚠️ Important:
 * Saved separately from «Зберегти зміни» and applies immediately.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { saveAutoHideThreshold } from "@/features/forum/forum-report-actions";

export function AutoHideCard({ initial }: { initial: number }) {
  const [value, setValue] = useState(String(initial));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const threshold = Number(value);
  const invalid =
    !value.trim() ||
    !Number.isInteger(threshold) ||
    threshold < 0 ||
    threshold > 50;

  function save() {
    setMessage(null);
    start(async () => {
      const result = await saveAutoHideThreshold(threshold);
      setMessage(
        result.ok
          ? { ok: true, text: "Збережено." }
          : { ok: false, text: result.error.message },
      );
    });
  }

  return (
    <section
      aria-labelledby="auto-hide-title"
      className="mt-4 space-y-3 rounded-xl border border-white/[0.07] bg-card p-4"
    >
      <h2 id="auto-hide-title" className="text-sm font-semibold text-white">
        Автоприховування за скаргами
      </h2>
      <p className="text-xs text-slate-400">
        Враховуються скарги акаунтів, старших за 7 днів. Дописи модераторів і
        адміністраторів лише потрапляють у чергу. 0 вимикає функцію.
        Застосовується до наступних скарг.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-slate-300">
            Приховувати після скарг від стількох людей
          </span>
          <input
            type="number"
            min={0}
            max={50}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 w-28 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
          />
        </label>
        <Button
          type="button"
          size="sm"
          disabled={pending || invalid}
          onClick={save}
        >
          Зберегти поріг
        </Button>
      </div>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={\`text-sm \${message.ok ? "text-emerald-300" : "text-rose-300"}\`}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
`,
);
console.log(pending.size, "files edited");
