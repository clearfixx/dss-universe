/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-mod-queue.tsx
 *
 * 🎯 Purpose:
 * The moderation queue on the forum front page (owner mockup 2026-11-30):
 * reported posts with «Скарга хибна» and «Приховати», and ban appeals for
 * administrators.
 *
 * ⚠️ Important:
 * Rendered for moderators only. The API returns just the posts the viewer
 * may moderate and re-checks every decision. Premoderation and auto-hidden
 * tabs arrive with their own stages.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { Flag, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type {
  ForumReportQueueQuery,
  ForumSubmissionQueueQuery,
} from "@/gql/graphql";

import { ForumActionDialog } from "./forum-action-dialog";
import { moderateForumPost } from "./forum-actions";
import { ForumDocument } from "./forum-document";
import { forumWhen } from "./forum-format";
import {
  approveSubmission,
  rejectSubmission,
} from "./forum-premoderation-actions";
import { ForumSubmissionExtras } from "./forum-submission-extras";
import { dismissForumPostReports } from "./forum-report-actions";
import { reportCount, reportReason } from "./forum-report-model";

type Queue = ForumReportQueueQuery["forumReportQueue"];
type Reported = Queue["items"][number];

export type ForumQueueAppeals = Readonly<{
  total: number;
  items: ReadonlyArray<{ id: string; name: string; createdAt: string }>;
}>;

const who = (
  person: { username: string; displayName?: string | null } | null | undefined,
) => person?.displayName || person?.username || "Учасник";

const postHref = (item: Reported) => `/community/forum/posts/${item.postId}`;

function ReportRow({ item }: { item: Reported }) {
  const [open, setOpen] = useState<"hide" | "dismiss" | "details" | null>(null);
  const reason = reportReason(item.category);
  const dialog = (key: "hide" | "dismiss") => ({
    open: open === key,
    onOpenChange: (next: boolean) => setOpen(next ? key : null),
  });
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.06] px-4 py-3 last:border-b-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-rose-300">
        <Flag className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
          <span className="rounded border border-rose-400/50 px-1.5 py-px text-rose-300">
            {reason} · {reportCount(item.reports.length)}
          </span>
          {item.autoHidden ? (
            <span className="rounded border border-amber-400/50 px-1.5 py-px text-amber-300">
              приховано автоматично
            </span>
          ) : null}
          <span className="text-slate-200">{who(item.author)}</span>
          <span>
            · {item.forumTitle} · {item.topicTitle} · #{item.postNumber}
          </span>
        </p>
        <Link
          href={postHref(item)}
          className="mt-1 block truncate text-sm text-slate-200 hover:text-violet-200"
        >
          {item.excerpt || "Допис без тексту"}
        </Link>
        {open === "details" ? (
          <ul aria-label="Скарги" className="mt-2 space-y-1 text-xs">
            {item.reports.map((report, index) => (
              <li key={index} className="text-slate-400">
                <span className="text-slate-200">{who(report.reporter)}</span>:{" "}
                {reportReason(report.category)}
                {report.comment ? ` — ${report.comment}` : ""} ·{" "}
                {forumWhen(report.createdAt as string)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="flex gap-2">
        <ForumActionDialog
          {...dialog("dismiss")}
          title="Скарга хибна?"
          description={
            item.autoHidden
              ? "Текст знову побачать усі, а відкриті скарги закриються."
              : "Допис лишиться без змін, а відкриті скарги на нього закриються."
          }
          confirmLabel="Скарга хибна"
          run={() => dismissForumPostReports(item.postId)}
          trigger={(show) => (
            <Button type="button" variant="outline" size="sm" onClick={show}>
              Скарга хибна
            </Button>
          )}
        />
        {/* A first post is removed only together with its topic. */}
        {item.postNumber === 1 ? null : (
          <ForumActionDialog
            {...dialog("hide")}
            title="Приховати допис?"
            description="Скарги на нього буде закрито як підтверджені. Допис можна відновити."
            confirmLabel="Приховати"
            destructive
            fields={[
              {
                name: "reason",
                label: "Причина",
                kind: "textarea",
                placeholder: `Скарга: ${reason}`,
                hint: "Порожнє поле підставить причину зі скарги.",
              },
            ]}
            run={(values) =>
              moderateForumPost(
                item.postId,
                "HIDE",
                values.reason?.trim() || `Скарга: ${reason}`,
                "/community",
              )
            }
            trigger={(show) => (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={show}
              >
                Приховати
              </Button>
            )}
          />
        )}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Ще про допис #${item.postNumber} у темі «${item.topicTitle}»`}
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem
              onSelect={() => setOpen(open === "details" ? null : "details")}
            >
              {open === "details" ? "Згорнути скарги" : "Хто й чому скаржився"}
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={postHref(item)}>Відкрити допис</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

type Submissions = ForumSubmissionQueueQuery["forumSubmissionQueue"];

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
      <ForumSubmissionExtras tags={item.tags} poll={item.poll} />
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
  autoHidden = null,
}: {
  /** Reported posts whose text the reports already hide. */
  autoHidden?: Queue | null;
  /** Posts waiting for approval, when any forum of the viewer holds them. */
  submissions?: Submissions | null;
  queue: Queue;
  /** Ban appeals are decided by administrators only. */
  appeals?: ForumQueueAppeals | null;
}) {
  const [tab, setTab] = useState<
    "reports" | "autohidden" | "premoderation" | "appeals"
  >("reports");
  const tabs = [
    { id: "reports" as const, label: "Скарги", count: queue.total },
    ...(submissions
      ? [
          {
            id: "premoderation" as const,
            label: "Премодерація",
            count: submissions.total,
          },
        ]
      : []),
    ...(appeals
      ? [{ id: "appeals" as const, label: "Апеляції", count: appeals.total }]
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
  ];
  return (
    <section
      aria-labelledby="mod-queue-title"
      className="overflow-hidden rounded-xl border border-white/[0.07] bg-card"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-white/[0.07] px-4 py-2.5">
        <span className="rounded bg-amber-300 px-1.5 text-[11px] font-bold text-slate-950">
          MOD
        </span>
        <h2 id="mod-queue-title" className="font-semibold text-white">
          Черга модерації
        </h2>
        <div role="tablist" aria-label="Черги" className="flex gap-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className="rounded-lg px-3 py-1 text-sm text-slate-400 aria-selected:bg-white/[0.08] aria-selected:text-white"
            >
              {item.label} <span className="text-violet-300">{item.count}</span>
            </button>
          ))}
        </div>
        <Link
          href="/community/moderation"
          className="ml-auto text-sm text-violet-300 hover:underline"
        >
          Панель →
        </Link>
      </header>
      {tab === "reports" ? (
        <div role="tabpanel">
          {queue.items.length ? (
            <ul>
              {queue.items.map((item) => (
                <ReportRow key={item.postId} item={item} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-slate-400">
              Нових скарг немає.
            </p>
          )}
          {queue.total > queue.items.length ? (
            <p className="border-t border-white/[0.06] px-4 py-2 text-xs text-slate-500">
              Показано {queue.items.length} з {queue.total}. Решта з’явиться
              після рішень щодо цих.
            </p>
          ) : null}
        </div>
      ) : tab === "autohidden" && autoHidden ? (
        <div role="tabpanel">
          <ul>
            {autoHidden.items.map((item) => (
              <ReportRow key={item.postId} item={item} />
            ))}
          </ul>
        </div>
      ) : tab === "premoderation" && submissions ? (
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
      ) : appeals ? (
        <div role="tabpanel">
          {appeals.items.length ? (
            <ul>
              {appeals.items.map((appeal) => (
                <li
                  key={appeal.id}
                  className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] px-4 py-3 text-sm last:border-b-0"
                >
                  <span className="min-w-0 flex-1 text-slate-200">
                    Апеляція на бан: {appeal.name}
                    <span className="ml-2 text-xs text-slate-500">
                      {forumWhen(appeal.createdAt)}
                    </span>
                  </span>
                  <Link
                    href="/command-deck/moderation/appeals"
                    className="text-violet-300 hover:underline"
                  >
                    Розглянути
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-slate-400">
              Апеляцій на розгляді немає.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
