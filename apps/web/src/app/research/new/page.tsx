import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { loadResearchReviewQueue } from "@/features/research/research-data";
import { ResearchEditor } from "@/features/research/research-editor";

export default async function NewResearchPage() {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent("/research/new")}`);
  const canSelfPublish = await loadResearchReviewQueue()
    .then(() => true)
    .catch(() => false);
  return (
    <DssApplicationShell>
      <ResearchEditor canSelfPublish={canSelfPublish} />
    </DssApplicationShell>
  );
}
