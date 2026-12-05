import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { EditorDocumentView } from "@/features/editor/editor-document-view";
import {
  loadResearchDiff,
  loadResearchPage,
} from "@/features/research/research-data";

type Props = {
  params: Promise<{ language: string; slug: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
};

export default async function ResearchDiffPage({
  params,
  searchParams,
}: Props) {
  const { language, slug } = await params;
  const path = `/research/${language}/${slug}`;
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent(`${path}/history`)}`);
  const { from, to } = await searchParams;
  if (!from || !to) notFound();
  const page = await loadResearchPage(language, slug);
  if (!page) notFound();
  const diff = await loadResearchDiff(page.id, from, to);
  if (!diff) notFound();
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          href={`${path}/history`}
          className="text-sm text-cyan-300 hover:underline"
        >
          ← Історія {page.title}
        </Link>
        <h1 className="text-3xl font-semibold">Порівняння ревізій</h1>
        <div className="grid gap-5 lg:grid-cols-2">
          <section
            aria-label="Попередня ревізія"
            className="space-y-3 rounded-xl border border-white/10 p-5"
          >
            <h2 className="text-lg font-semibold">Було</h2>
            <EditorDocumentView
              documentJson={diff.fromDocumentJson}
              fileUrl={() => null}
            />
          </section>
          <section
            aria-label="Наступна ревізія"
            className="space-y-3 rounded-xl border border-white/10 p-5"
          >
            <h2 className="text-lg font-semibold">Стало</h2>
            <EditorDocumentView
              documentJson={diff.toDocumentJson}
              fileUrl={() => null}
            />
          </section>
        </div>
      </div>
    </DssApplicationShell>
  );
}
