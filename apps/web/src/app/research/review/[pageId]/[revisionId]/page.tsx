import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { EditorDocumentView } from "@/features/editor/editor-document-view";
import { loadResearchPending } from "@/features/research/research-data";
import { ResearchReviewActions } from "@/features/research/research-review-actions";

type Props = { params: Promise<{ pageId: string; revisionId: string }> };

export default async function ResearchReviewDetailPage({ params }: Props) {
  const { pageId, revisionId } = await params;
  if (!(await loadSessionViewer()))
    redirect(
      `/login?returnTo=${encodeURIComponent(`/research/review/${pageId}/${revisionId}`)}`,
    );
  const data = await loadResearchPending(pageId, revisionId).catch(() => null);
  if (!data?.researchPendingRevision) notFound();
  const revision = data.researchPendingRevision;
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-4xl space-y-7">
        <Link
          href="/research/review"
          className="text-sm text-cyan-300 hover:underline"
        >
          ← Черга рецензування
        </Link>
        <header>
          <p className="text-sm text-slate-400">Ревізія №{revision.number}</p>
          <h1 className="mt-2 text-3xl font-semibold">{revision.title}</h1>
          <p className="mt-2 text-slate-300">{revision.summary}</p>
          <p className="mt-2 text-sm text-slate-400">{revision.editSummary}</p>
        </header>
        <article
          aria-label="Текст на перевірці"
          className="rounded-2xl border border-white/10 p-5"
        >
          <EditorDocumentView
            documentJson={revision.documentJson}
            fileUrl={() => null}
          />
        </article>
        {data.researchRevisionReviewHistory.length ? (
          <section aria-label="Попередні рішення">
            <h2 className="mb-3 text-lg font-semibold">Історія рішень</h2>
            <ul className="space-y-2 text-sm text-slate-300">
              {data.researchRevisionReviewHistory.map((decision) => (
                <li key={decision.id}>
                  {decision.action} · {decision.reason || "Без примітки"}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <ResearchReviewActions pageId={pageId} revisionId={revisionId} />
      </div>
    </DssApplicationShell>
  );
}
