import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { loadResearchViewerCapabilities } from "@/features/research/research-data";
import { ResearchEditor } from "@/features/research/research-editor";

export default async function NewResearchPage() {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent("/research/new")}`);
  const canSelfPublish = (await loadResearchViewerCapabilities()).canReview;
  return (
    <DssApplicationShell>
      <ResearchEditor canSelfPublish={canSelfPublish} />
    </DssApplicationShell>
  );
}
