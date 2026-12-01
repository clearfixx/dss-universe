"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-trash-posts.tsx
 *
 * 🎯 Purpose:
 * «Дописи» tab of the trash: deleted replies with who removed them and why,
 * restore, and permanent deletion for the platform owner.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { moderateForumPost, purgeForumPost } from "./forum-actions";
import type { ForumTrashPostsPage } from "./forum-data";
import { forumAgo, forumMemberName } from "./forum-format";
import { ForumPurgeDialog } from "./forum-purge-dialog";
import { retentionDeadline, type ForumRetention } from "./forum-retention";

type Row = ForumTrashPostsPage["items"][number];

const PATH = "/community/moderation/trash";

export function ForumTrashPosts({
  items,
  sections,
  retention,
}: {
  items: readonly Row[];
  sections: Readonly<Record<string, string>>;
  retention: ForumRetention;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [purging, setPurging] = useState<Row | null>(null);
  const [pending, start] = useTransition();

  function restore(postId: string) {
    setMessage(null);
    start(async () => {
      const result = await moderateForumPost(postId, "RESTORE", "", PATH);
      setMessage(result.ok ? "Допис відновлено." : result.error.message);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {message ? (
        <p
          role="status"
          className="rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-slate-200"
        >
          {message}
        </p>
      ) : null}
      <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-card">
        {items.map((post) => {
          const label = `#${post.number} у темі «${post.topicTitle}»`;
          const deadline = retentionDeadline(post.deletedAt, retention);
          return (
            <li
              key={post.postId}
              className="flex flex-wrap items-start gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1 basis-64">
                <Link
                  href={`/community/forum/topics/${post.topicId}`}
                  className="block truncate font-medium text-white hover:text-violet-200"
                >
                  {label}
                </Link>
                <p className="mt-0.5 line-clamp-2 break-words text-sm text-slate-300">
                  {post.excerpt}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
                  <span>{sections[post.forumId] ?? "Розділ"}</span>
                  <span>Автор: {forumMemberName(post.author)}</span>
                  <span>
                    Видалено:{" "}
                    {post.deletedBy
                      ? forumMemberName(post.deletedBy)
                      : "невідомо"}
                    {post.deletedAt ? `, ${forumAgo(post.deletedAt)}` : ""}
                  </span>
                  {post.reason ? <span>Причина: {post.reason}</span> : null}
                  {deadline ? (
                    <span className="text-amber-300/80">
                      Зберігається до {deadline}
                    </span>
                  ) : null}
                </p>
              </div>
              <span className="flex gap-1.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => restore(post.postId)}
                  title="Відновити"
                  aria-label={`Відновити допис ${label}`}
                  className="flex size-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:border-violet-400 disabled:opacity-50"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                </button>
                {retention.canManage ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setPurging(post)}
                    title="Видалити остаточно"
                    aria-label={`Видалити остаточно допис ${label}`}
                    className="flex size-9 items-center justify-center rounded-lg border border-rose-500/30 text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      {purging ? (
        <ForumPurgeDialog
          title="Остаточне видалення допису"
          description="Цю дію неможливо скасувати. Текст допису, історія правок і прив’язки файлів зітруться назавжди."
          run={(reason) => purgeForumPost(purging.postId, reason, PATH)}
          onClose={() => setPurging(null)}
        />
      ) : null}
    </div>
  );
}
