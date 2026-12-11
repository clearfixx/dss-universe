import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  loadResearchHistory,
  loadResearchPage,
  loadResearchViewerCapabilities,
} from "@/features/research/research-data";
import { ResearchRollback } from "@/features/research/research-rollback";
import { researchReviewLabel } from "@/features/research/research-labels";

type Props = { params: Promise<{ language: string; slug: string }> };

export default async function ResearchHistoryPage({ params }: Props) {
  const { language, slug } = await params;
  const path = `/research/${language}/${slug}`;
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent(`${path}/history`)}`);
  const page = await loadResearchPage(language, slug);
  if (!page) notFound();
  const [history, canRollback] = await Promise.all([
    loadResearchHistory(page.id),
    loadResearchViewerCapabilities().then(
      (capabilities) => capabilities.canReview,
    ),
  ]);
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href={path} className="text-sm text-cyan-300 hover:underline">
          ← {page.title}
        </Link>
        <header>
          <h1 className="text-3xl font-semibold">Історія правок</h1>
          <p className="mt-2 text-slate-400">
            Прийняті ревізії не змінюються після публікації. Відкат створює
            новий факт історії.
          </p>
        </header>
        {history.length ? (
          <ol className="space-y-4">
            {history.map((item) => (
              <li
                key={item.id}
                className="space-y-3 rounded-xl border border-white/10 p-5"
              >
                <div>
                  <h2 className="font-semibold">Ревізія №{item.number}</h2>
                  <p className="text-sm text-slate-400">
                    {item.editSummary} ·{" "}
                    {new Date(String(item.createdAt)).toLocaleDateString(
                      "uk-UA",
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {researchReviewLabel(
                      item.publicationDecision ?? item.state,
                    )}
                  </p>
                </div>
                {item.id !== page.revisionId ? (
                  <Link
                    className="text-sm text-cyan-300 hover:underline"
                    href={`${path}/diff?from=${encodeURIComponent(item.id)}&to=${encodeURIComponent(page.revisionId)}`}
                  >
                    Порівняти з поточною
                  </Link>
                ) : null}
                {canRollback && item.id !== page.revisionId ? (
                  <ResearchRollback
                    pageId={page.id}
                    revisionId={item.id}
                    generation={page.generation}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-8 text-slate-400">
            Історія поки недоступна.
          </p>
        )}
      </div>
    </DssApplicationShell>
  );
}
