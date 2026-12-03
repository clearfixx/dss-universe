import { FilePlus2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { Button } from "@/components/ui/button";
import { loadSessionViewer } from "@/features/auth/session-data";
import { loadResearchOwnDrafts } from "@/features/research/research-data";

export default async function ResearchDraftsPage() {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent("/research/drafts")}`);
  const drafts = await loadResearchOwnDrafts();
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">
              Research Lab
            </p>
            <h1 className="mt-2 text-3xl font-semibold">Мої чернетки</h1>
          </div>
          <Button asChild>
            <Link href="/research/new">
              <FilePlus2 className="size-4" /> Нова стаття
            </Link>
          </Button>
        </header>
        {drafts.length ? (
          <ul className="space-y-3">
            {drafts.map((draft) => (
              <li key={draft.id}>
                <Link
                  href={`/research/drafts/${draft.pageId}`}
                  className="block rounded-xl border border-white/10 p-5 hover:border-cyan-400/40"
                >
                  <span className="font-medium">
                    Чернетка {String(draft.pageId).slice(0, 8)}
                  </span>
                  <span className="mt-1 block text-sm text-slate-400">
                    Версія {draft.version} ·{" "}
                    {new Date(String(draft.updatedAt)).toLocaleDateString(
                      "uk-UA",
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-white/15 p-8 text-slate-400">
            Чернеток поки немає.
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
