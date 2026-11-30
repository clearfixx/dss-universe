// One-off edit: send held posts to review, show them to the author, add the
// queue tab, the forum setting and the badge. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const web = "apps/web/src/";
const forum = web + "features/forum/";

edit(forum + "forum-reply-composer.tsx", [
  [
    `      const result = await createForumReply(
        {
          topicId,
          documentJson: JSON.stringify(document),
          replyToNumber: target,
          quotedNumbers: forumQuotedNumbers(document),
        },
        path,
      );
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setDocument`,
    `      const input = {
        topicId,
        documentJson: JSON.stringify(document),
        replyToNumber: target,
        quotedNumbers: forumQuotedNumbers(document),
      };
      const result = await createForumReply(input, path);
      let held = false;
      if (!result.ok) {
        // A forum with premoderation refuses to publish; try the queue.
        if (result.error.code === "CONFLICT") {
          held = (await submitReplyForReview(input)).ok;
        }
        if (!held) {
          setError(result.error.message);
          return;
        }
      }
      setSent(held);
      setDocument`,
  ],
  [
    `      router.push(\`\${lastPage}#post-\${result.data.number}\`);`,
    `      if (result.ok) router.push(\`\${lastPage}#post-\${result.data.number}\`);
      else router.refresh();`,
  ],
  [
    `  const [uploading, setUploading] = useState(false);`,
    `  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);`,
  ],
  [
    `        {error ? (`,
    `        {sent ? (
          <p role="status" className="text-sm text-amber-300">
            Відповідь надіслано на перевірку. Вона з’явиться після схвалення.
          </p>
        ) : null}
        {error ? (`,
  ],
  [
    `import { forumQuotedNumbers } from "./forum-quote-model";`,
    `import { submitReplyForReview } from "./forum-premoderation-actions";
import { forumQuotedNumbers } from "./forum-quote-model";`,
  ],
]);

edit(forum + "forum-topic-composer.tsx", [
  [
    `      const created = await createForumTopic({
        forumId,
        kind,
        title: title.trim(),
        documentJson: JSON.stringify(document),
      });
      if (!created.ok) {
        setError(created.error.message);
        return;
      }`,
    `      const input = {
        forumId,
        kind,
        title: title.trim(),
        documentJson: JSON.stringify(document),
      };
      const created = await createForumTopic(input);
      if (!created.ok) {
        // A forum with premoderation refuses to publish; try the queue.
        if (
          created.error.code === "CONFLICT" &&
          (await submitTopicForReview(input)).ok
        ) {
          router.push(\`/community/forum/\${forumId}?sent=1\`);
          return;
        }
        setError(created.error.message);
        return;
      }`,
  ],
  [
    `import { forumEditorPermissions }`,
    `import { submitTopicForReview } from "./forum-premoderation-actions";
import { forumEditorPermissions }`,
  ],
]);

edit(forum + "forum-topic-composer.spec.tsx", [
  [
    `vi.mock("./forum-actions", () => ({`,
    `vi.mock("./forum-premoderation-actions", () => ({
  submitTopicForReview: vi.fn(),
}));
vi.mock("./forum-actions", () => ({`,
  ],
]);

edit(forum + "forum-section-badges.tsx", [
  [
    `  teamOnly?: boolean;
};`,
    `  teamOnly?: boolean;
  premoderated?: boolean;
};`,
  ],
  [
    `      {section.teamOnly ? (`,
    `      {section.premoderated ? (
        <span className={\`\${badge} border-sky-400/50 text-sky-300\`}>
          премодерація
        </span>
      ) : null}
      {section.teamOnly ? (`,
  ],
]);

const graphql = web + "graphql/operations/forum.graphql";
let operations = readFileSync(graphql, "utf8").replace(/\r\n/g, "\n");
if (!/^ +teamOnly$/m.test(operations)) throw new Error("teamOnly");
operations = operations.replace(
  /^( +)teamOnly$/gm,
  "$1teamOnly\n$1premoderated",
);
writeFileSync(graphql, operations);

const queue = forum + "forum-mod-queue.tsx";
edit(queue, [
  [
    `export function ForumModQueue({
  queue,
  appeals = null,
}: {`,
    `type Submissions = ForumSubmissionQueueQuery["forumSubmissionQueue"];

function SubmissionRow({ item }: { item: Submissions["items"][number] }) {
  const [open, setOpen] = useState<"approve" | "reject" | null>(null);
  const [full, setFull] = useState(false);
  const dialog = (key: "approve" | "reject") => ({
    open: open === key,
    onOpenChange: (next: boolean) => setOpen(next ? key : null),
  });
  return (
    <li className="space-y-2 border-b border-white/[0.06] px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span className="rounded border border-sky-400/50 px-1.5 py-px text-sky-300">
              {item.topicId ? "відповідь" : "нова тема"}
            </span>
            <span className="text-slate-200">{who(item.author)}</span>
            <span>
              · {item.forumTitle} · {item.title} ·{" "}
              {forumWhen(item.createdAt as string)}
            </span>
          </p>
          <p className="mt-1 truncate text-sm text-slate-200">
            {item.excerpt || "Допис без тексту"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={full}
            onClick={() => setFull(!full)}
          >
            {full ? "Згорнути" : "Прочитати"}
          </Button>
          <ForumActionDialog
            {...dialog("approve")}
            title="Опублікувати допис?"
            description="Він з’явиться на форумі від імені автора."
            confirmLabel="Схвалити"
            run={() => approveSubmission(item.id)}
            trigger={(show) => (
              <Button type="button" size="sm" onClick={show}>
                Схвалити
              </Button>
            )}
          />
          <ForumActionDialog
            {...dialog("reject")}
            title="Відхилити допис?"
            description="Причину й свій текст бачитиме лише автор."
            confirmLabel="Відхилити"
            destructive
            fields={[
              {
                name: "reason",
                label: "Причина",
                kind: "textarea",
                required: true,
              },
            ]}
            run={(values) => rejectSubmission(item.id, values.reason)}
            trigger={(show) => (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={show}
              >
                Відхилити
              </Button>
            )}
          />
        </div>
      </div>
      {full ? (
        <div className="rounded-lg border border-white/10 bg-slate-950/60 p-3">
          <ForumDocument documentJson={item.documentJson} />
        </div>
      ) : null}
    </li>
  );
}

export function ForumModQueue({
  queue,
  appeals = null,
  submissions = null,
}: {
  /** Posts waiting for approval, when any forum of the viewer holds them. */
  submissions?: Submissions | null;`,
  ],
  [
    `  const [tab, setTab] = useState<"reports" | "appeals">("reports");`,
    `  const [tab, setTab] = useState<"reports" | "premoderation" | "appeals">(
    "reports",
  );`,
  ],
  [
    `    ...(appeals
      ? [`,
    `    ...(submissions
      ? [
          {
            id: "premoderation" as const,
            label: "Премодерація",
            count: submissions.total,
          },
        ]
      : []),
    ...(appeals
      ? [`,
  ],
  [
    `      ) : appeals ? (`,
    `      ) : tab === "premoderation" && submissions ? (
        <div role="tabpanel">
          {submissions.items.length ? (
            <ul>
              {submissions.items.map((item) => (
                <SubmissionRow key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-slate-400">
              Дописів на перевірці немає.
            </p>
          )}
        </div>
      ) : appeals ? (`,
  ],
  [
    `import type { ForumReportQueueQuery } from "@/gql/graphql";`,
    `import type {
  ForumReportQueueQuery,
  ForumSubmissionQueueQuery,
} from "@/gql/graphql";`,
  ],
  [
    `import { forumWhen } from "./forum-format";`,
    `import { ForumDocument } from "./forum-document";
import { forumWhen } from "./forum-format";
import {
  approveSubmission,
  rejectSubmission,
} from "./forum-premoderation-actions";`,
  ],
]);

edit(forum + "forum-mod-queue.spec.tsx", [
  [
    `vi.mock("./forum-report-actions", () => ({`,
    `vi.mock("./forum-premoderation-actions", () => ({
  approveSubmission: vi.fn(() => Promise.resolve({ ok: true, data: "p9" })),
  rejectSubmission: vi.fn(),
}));
vi.mock("./forum-report-actions", () => ({`,
  ],
  [
    `  it("declines the count in Ukrainian", () => {`,
    `  it("approves a waiting post from the premoderation tab", async () => {
    render(
      <ForumModQueue
        queue={{ total: 0, items: [] }}
        submissions={{
          total: 1,
          items: [
            {
              id: "s1",
              forumId: "f1",
              forumTitle: "Backend",
              topicId: "t1",
              title: "Node.js",
              status: "PENDING",
              documentJson: "{}",
              excerpt: "Перша відповідь",
              createdAt: "2026-11-30T10:00:00.000Z",
              rejectionReason: null,
              author: { username: "newbie", displayName: null },
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Премодерація/ }));
    expect(screen.getByText("Перша відповідь")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Схвалити" }));
    expect(approveSubmission).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Схвалити" }).at(-1)!,
    );
    await waitFor(() => expect(approveSubmission).toHaveBeenCalledWith("s1"));
  });

  it("declines the count in Ukrainian", () => {`,
  ],
  [
    `import { dismissForumPostReports } from "./forum-report-actions";`,
    `import { approveSubmission } from "./forum-premoderation-actions";
import { dismissForumPostReports } from "./forum-report-actions";`,
  ],
]);

const hub = web + "app/community/(hub)/page.tsx";
edit(hub, [
  [
    `  const [reportQueue, banAppeals] = await Promise.all([`,
    `  const [reportQueue, banAppeals, submissions] = await Promise.all([`,
  ],
  [
    `    administers ? loadBanAppeals("PENDING", 1).catch(() => null) : null,
  ]);`,
    `    administers ? loadBanAppeals("PENDING", 1).catch(() => null) : null,
    moderation ? loadSubmissionQueue(5) : null,
  ]);`,
  ],
  [
    `                queue={reportQueue}
`,
    `                queue={reportQueue}
                submissions={submissions}
`,
  ],
  [
    `import { ForumModQueue }`,
    `import { loadSubmissionQueue } from "@/features/forum/forum-premoderation-actions";
import { ForumModQueue }`,
  ],
]);

const topicPage = web + "app/community/forum/topics/[topicId]/page.tsx";
edit(topicPage, [
  [
    `          {canWrite ? (
            <ForumReplyComposer`,
    `          {viewer ? (
            <ForumMySubmissions
              items={(await loadMySubmissions({ topicId: topic.id })) ?? []}
            />
          ) : null}

          {canWrite ? (
            <ForumReplyComposer`,
  ],
  [
    `import { ForumReplyComposer }`,
    `import { ForumMySubmissions } from "@/features/forum/forum-my-submissions";
import { loadMySubmissions } from "@/features/forum/forum-premoderation-actions";
import { ForumReplyComposer }`,
  ],
]);

const sectionPage = web + "app/community/forum/[forumId]/page.tsx";
edit(sectionPage, [
  [
    `          {subforums.length ? (
            <section
              aria-labelledby="subforums-title"`,
    `          {viewer ? (
            <ForumMySubmissions
              items={(await loadMySubmissions({ forumId })) ?? []}
            />
          ) : null}

          {subforums.length ? (
            <section
              aria-labelledby="subforums-title"`,
  ],
  [
    `import { ForumTopicRow }`,
    `import { ForumMySubmissions } from "@/features/forum/forum-my-submissions";
import { loadMySubmissions } from "@/features/forum/forum-premoderation-actions";
import { ForumTopicRow }`,
  ],
]);

const deck = web + "app/command-deck/community-hub/page.tsx";
edit(deck, [
  [
    `      {!selected && signaturesEnabled !== null ? (`,
    `      {premoderation && selected?.kind === "forum" ? (
        <PremoderationCard
          key={selected.id}
          forumId={selected.id}
          initial={premoderation}
        />
      ) : null}
      {!selected && signaturesEnabled !== null ? (`,
  ],
  [
    `  return (
    <CommandDeckFrame`,
    `  const premoderation =
    selected?.kind === "forum" ? await loadPremoderation(selected.id) : null;

  return (
    <CommandDeckFrame`,
  ],
  [
    `import { SignatureSwitch }`,
    `import { PremoderationCard } from "@/features/command-deck/premoderation-card";
import { loadPremoderation } from "@/features/forum/forum-premoderation-actions";
import { SignatureSwitch }`,
  ],
]);
