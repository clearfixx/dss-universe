/** DSS Design Studio: prototype viewer. Admin area; unknown ids are 404. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { PrototypeViewer } from "@/components/design/studio/prototype-viewer";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { getPrototype, parseScope, parseViewport, resolveScenario } from "@/features/design-prototypes/registry";

export const metadata: Metadata = { title: "Prototype | Command Deck", robots: { index: false, follow: false } };

type Params = { id: string };
type Search = { scope?: string; scenario?: string; viewport?: string };

export default async function PrototypeViewerPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const { id } = await params;
  const entry = getPrototype(id);
  if (!entry) notFound();
  const query = await searchParams;
  return (
    <CommandDeckFrame
      breadcrumbs={[
        { href: "/command-deck", label: "Command Deck" },
        { href: "/command-deck/design/prototypes", label: "Screen Prototypes" },
        { label: entry.metadata.title },
      ]}
    >
      <PrototypeViewer
        metadata={entry.metadata}
        initialScope={parseScope(query.scope)}
        initialScenario={resolveScenario(entry.metadata, query.scenario)}
        initialViewport={parseViewport(entry.metadata, query.viewport)}
      />
    </CommandDeckFrame>
  );
}
