/**
 * DSS Design Studio: screen prototype catalog (Command Deck, internal).
 * Admin area: 404 unless IAM grants Command Deck access.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { PrototypeCatalog } from "@/components/design/studio/prototype-catalog";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { PROTOTYPE_REGISTRY } from "@/features/design-prototypes/registry";

export const metadata: Metadata = { title: "Screen Prototypes | Command Deck", robots: { index: false, follow: false } };

export default async function PrototypesPage() {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  return (
    <CommandDeckFrame breadcrumbs={[{ href: "/command-deck", label: "Command Deck" }, { label: "Screen Prototypes" }]}>
      <PrototypeCatalog prototypes={PROTOTYPE_REGISTRY.map((entry) => entry.metadata)} />
    </CommandDeckFrame>
  );
}
