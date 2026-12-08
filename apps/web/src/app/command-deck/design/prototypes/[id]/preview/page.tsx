/**
 * DSS Design Studio: standalone preview. No Command Deck chrome; used as the
 * iframe document of the viewer and for full-screen browser testing. Same
 * access control as the Studio: 404 without Command Deck access.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrototypeRuntime } from "@/components/design/studio/prototype-runtime";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { resolvePreview } from "@/features/design-prototypes/registry";

export const metadata: Metadata = { title: "Prototype preview", robots: { index: false, follow: false } };

export default async function PrototypePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scope?: string; scenario?: string }>;
}) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const { id } = await params;
  const selection = resolvePreview(id, await searchParams);
  if (!selection) notFound();
  return <PrototypeRuntime id={selection.entry.metadata.id} scope={selection.scope} scenario={selection.scenario} />;
}
