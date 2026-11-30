/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-submission-extras.tsx
 *
 * 🎯 Purpose:
 * The tags and the poll a waiting topic will get after approval, shown to
 * its author and to moderators.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumSubmissionFieldsFragment } from "@/gql/graphql";

type Extras = Pick<ForumSubmissionFieldsFragment, "tags" | "poll">;

export function ForumSubmissionExtras({ tags, poll }: Extras) {
  return (
    <>
      {tags.length ? (
        <ul aria-label="Теги теми" className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className="rounded-md bg-white/[0.05] px-2.5 py-1 text-xs text-slate-300"
            >
              #{tag}
            </li>
          ))}
        </ul>
      ) : null}
      {poll ? (
        <div className="rounded-lg border border-white/[0.09] p-3 text-sm">
          <p className="font-semibold text-slate-200">
            Опитування: {poll.question}
          </p>
          <ul className="mt-1 list-disc pl-5 text-slate-300">
            {poll.options.map((option) => (
              <li key={option}>{option}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-500">
            {poll.visibility === "ANONYMOUS" ? "Анонімне" : "Відкрите"}
          </p>
        </div>
      ) : null}
    </>
  );
}
