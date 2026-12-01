"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-trash-table.tsx
 *
 * 🎯 Purpose:
 * Forum trash table (P1 B07): trashed topics with section and who moved
 * them, row selection, single and bulk restore.
 *
 * ⚠️ Important:
 * The API re-checks moderation for every restore. Permanent deletion is
 * offered only to the platform owner (owner decisions 2026-11-26 and
 * 2026-12-01): it erases content and cannot be undone.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { MessageSquare, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { cn } from "@/lib/utils";

import { purgeForumTopic, setForumTopicTrashed } from "./forum-actions";
import { ForumAvatar } from "./forum-avatar";
import type { ForumTrashPage } from "./forum-data";
import { forumAgo, forumMemberName } from "./forum-format";
import { REMOVAL_LABELS } from "./forum-removal";
import { ForumPurgeDialog } from "./forum-purge-dialog";
import { retentionDeadline, type ForumRetention } from "./forum-retention";

type Row = ForumTrashPage["items"][number];

const PATH = "/community/moderation/trash";

export function ForumTrashTable({
  items,
  sections,
  retention,
}: {
  items: readonly Row[];
  sections: Readonly<Record<string, string>>;
  retention: ForumRetention;
}) {
  const [purging, setPurging] = useState<readonly string[] | null>(null);
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const allSelected = items.length > 0 && selected.size === items.length;

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function restore(ids: readonly string[]) {
    setMessage(null);
    start(async () => {
      let restored = 0;
      for (const id of ids) {
        const result = await setForumTopicTrashed(id, null, PATH);
        if (!result.ok) {
          setMessage(
            `Відновлено ${restored} з ${ids.length}. ${result.error.message}`,
          );
          router.refresh();
          return;
        }
        restored += 1;
      }
      setSelected(new Set());
      setMessage(
        restored === 1 ? "Тему відновлено." : `Відновлено тем: ${restored}.`,
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {message ? (
        <p
          role="status"
          className="rounded-md bg-secondary px-3 py-2 text-sm text-foreground"
        >
          {message}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-card border border-border bg-card">
        <div className="hidden grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_6rem] items-center gap-3 border-b border-border px-3 py-2.5 text-xs text-muted-foreground md:grid">
          <input
            type="checkbox"
            aria-label="Вибрати всі"
            checked={allSelected}
            onChange={() =>
              setSelected(
                allSelected ? new Set() : new Set(items.map(({ id }) => id)),
              )
            }
            className="size-4 accent-primary"
          />
          <span>Тема</span>
          <span>Розділ</span>
          <span>Видалено</span>
          <span className="sr-only">Дії</span>
        </div>
        <ul>
          {items.map((topic) => {
            const replies = Math.max(0, topic.postCount - 1);
            return (
              <li
                key={topic.id}
                className={cn(
                  "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-border px-3 py-3 last:border-b-0 md:grid-cols-[2.5rem_minmax(0,1fr)_12rem_13rem_6rem]",
                  selected.has(topic.id) && "bg-primary/10",
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`Вибрати «${topic.title}»`}
                  checked={selected.has(topic.id)}
                  onChange={() => toggle(topic.id)}
                  className="size-4 accent-primary"
                />
                <div className="min-w-0">
                  <Link
                    href={`/community/forum/topics/${topic.id}`}
                    className="block truncate font-medium text-white hover:text-link"
                  >
                    {topic.title}
                  </Link>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="size-3.5" aria-hidden="true" />
                      {replies}
                    </span>
                    <span>Автор: {forumMemberName(topic.author)}</span>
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
                      <span className="w-full text-muted-foreground">
                        «{topic.trashComment}»
                      </span>
                    ) : null}
                    <span className="md:hidden">
                      · {sections[topic.forumId] ?? "Розділ"} ·{" "}
                      {topic.trashedAt ? forumAgo(topic.trashedAt) : "—"}
                    </span>
                  </span>
                </div>
                <span className="hidden truncate text-sm text-foreground md:block">
                  {sections[topic.forumId] ?? "—"}
                </span>
                <span className="hidden min-w-0 items-center gap-2 md:flex">
                  {topic.trashedBy ? (
                    <ForumAvatar
                      member={topic.trashedBy}
                      className="size-8 text-[11px]"
                    />
                  ) : null}
                  <span className="min-w-0 text-xs">
                    <span className="block truncate text-foreground">
                      {topic.trashedBy
                        ? forumMemberName(topic.trashedBy)
                        : "Невідомо"}
                    </span>
                    <span className="block text-muted-foreground">
                      {topic.trashedAt ? forumAgo(topic.trashedAt) : "—"}
                    </span>
                  </span>
                </span>
                <span className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => restore([topic.id])}
                    title="Відновити"
                    aria-label={`Відновити «${topic.title}»`}
                    className="flex size-9 items-center justify-center rounded-md border border-border text-foreground hover:bg-secondary disabled:opacity-50"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </button>
                  {retention.canManage ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setPurging([topic.id])}
                      title="Видалити остаточно"
                      aria-label={`Видалити остаточно «${topic.title}»`}
                      className="flex size-9 items-center justify-center rounded-md border border-rose-500/30 text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-card px-4 py-3">
        <span className="text-sm text-foreground">Вибрано: {selected.size}</span>
        <button
          type="button"
          disabled={pending || selected.size === 0}
          onClick={() => restore([...selected])}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-white hover:bg-secondary disabled:opacity-50"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {pending ? "Відновлюємо…" : "Відновити вибрані"}
        </button>
        {retention.canManage ? (
          <button
            type="button"
            disabled={pending || selected.size === 0}
            onClick={() => setPurging([...selected])}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-rose-500/40 px-4 text-sm font-medium text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Видалити остаточно
          </button>
        ) : (
          <span className="text-xs text-muted-foreground">
            Остаточно видаляє лише власник платформи.
          </span>
        )}
      </div>
      {purging ? (
        <ForumPurgeDialog
          title={
            purging.length === 1
              ? "Остаточне видалення теми"
              : `Остаточне видалення тем: ${purging.length}`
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
      ) : null}
    </div>
  );
}
