import Link from "next/link";
import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  loadResearchReviewQueue,
  loadResearchViewerCapabilities,
  RESEARCH_REVIEW_PAGE_SIZE,
} from "@/features/research/research-data";

type Props = { searchParams: Promise<{ offset?: string }> };

export default async function ResearchReviewQueuePage({ searchParams }: Props) {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent("/research/review")}`);
  const offset = Math.max(
    0,
    Number.parseInt((await searchParams).offset ?? "0", 10) || 0,
  );
  const canReview = (await loadResearchViewerCapabilities()).canReview;
  const queue = canReview
    ? await loadResearchReviewQueue(offset).catch(() => null)
    : null;
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">
            Research Lab
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Черга рецензування</h1>
        </header>
        {!canReview ? (
          <p
            role="alert"
            className="rounded-xl border border-white/10 p-6 text-slate-300"
          >
            Доступ до рецензування має лише Guardian.
          </p>
        ) : queue === null ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/30 p-6 text-rose-200"
          >
            Не вдалося завантажити чергу. Спробуйте пізніше.
          </p>
        ) : queue.length ? (
          <ul className="space-y-3">
            {queue.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/research/review/${item.pageId}/${item.id}`}
                  className="block rounded-xl border border-white/10 p-5 hover:border-cyan-400/40"
                >
                  <span className="font-medium">
                    {item.title} · ревізія №{item.number}
                  </span>
                  <span className="mt-1 block text-sm text-slate-400">
                    Автор: {item.authorName} ·{" "}
                    {new Date(String(item.createdAt)).toLocaleDateString(
                      "uk-UA",
                    )}
                  </span>
                  {item.editSummary ? (
                    <span className="mt-2 block text-sm text-slate-300">
                      {item.editSummary}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-8 text-slate-400">
            Ревізій на перевірці немає.
          </p>
        )}
        {queue && (offset > 0 || queue.length === RESEARCH_REVIEW_PAGE_SIZE) ? (
          <nav
            aria-label="Сторінки черги"
            className="flex gap-4 text-sm text-cyan-300"
          >
            {offset > 0 ? (
              <Link
                href={`/research/review?offset=${Math.max(0, offset - RESEARCH_REVIEW_PAGE_SIZE)}`}
              >
                Попередня сторінка
              </Link>
            ) : null}
            {queue.length === RESEARCH_REVIEW_PAGE_SIZE ? (
              <Link
                href={`/research/review?offset=${offset + RESEARCH_REVIEW_PAGE_SIZE}`}
              >
                Наступна сторінка
              </Link>
            ) : null}
          </nav>
        ) : null}
        <Link
          href="/research"
          className="inline-block text-sm text-cyan-300 hover:underline"
        >
          До бібліотеки
        </Link>
      </div>
    </DssApplicationShell>
  );
}
