import { notFound, redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  loadResearchOwnDraft,
  loadResearchViewerCapabilities,
} from "@/features/research/research-data";
import { ResearchEditor } from "@/features/research/research-editor";

type Props = { params: Promise<{ pageId: string }> };

export default async function ResearchDraftPage({ params }: Props) {
  const { pageId } = await params;
  if (!(await loadSessionViewer()))
    redirect(
      `/login?returnTo=${encodeURIComponent(`/research/drafts/${pageId}`)}`,
    );
  const draft = await loadResearchOwnDraft(pageId);
  if (!draft) notFound();
  const canSelfPublish = (await loadResearchViewerCapabilities()).canReview;
  return (
    <DssApplicationShell>
      <ResearchEditor draft={draft} canSelfPublish={canSelfPublish} />
    </DssApplicationShell>
  );
}
