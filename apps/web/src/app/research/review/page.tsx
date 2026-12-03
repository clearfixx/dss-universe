import Link from "next/link";
import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { loadResearchReviewQueue } from "@/features/research/research-data";

export default async function ResearchReviewQueuePage() {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent("/research/review")}`);
  const queue = await loadResearchReviewQueue().catch(() => null);
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">
            Research Lab
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Черга рецензування</h1>
        </header>
        {queue === null ? (
          <p
            role="alert"
            className="rounded-xl border border-white/10 p-6 text-slate-300"
          >
            Доступ до рецензування має лише Guardian.
          </p>
        ) : queue.length ? (
          <ul className="space-y-3">
            {queue.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/research/review/${item.pageId}/${item.id}`}
                  className="block rounded-xl border border-white/10 p-5 hover:border-cyan-400/40"
                >
                  <span className="font-medium">Ревізія №{item.number}</span>
                  <span className="mt-1 block text-sm text-slate-400">
                    Сторінка {String(item.pageId).slice(0, 8)} ·{" "}
                    {new Date(String(item.createdAt)).toLocaleDateString(
                      "uk-UA",
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-8 text-slate-400">
            Ревізій на перевірці немає.
          </p>
        )}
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
