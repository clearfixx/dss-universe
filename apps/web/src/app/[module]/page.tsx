import { notFound } from "next/navigation";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { EmptyState } from "@/components/states/async-states";

const moduleNames: Record<string, string> = {
  members: "Community Members",
  research: "Research Lab",
  community: "Community Hub",
  knowledge: "Knowledge Nexus",
  academy: "Academy",
  media: "DSS Media Platform",
  ai: "AI Core",
};

type ModulePageProps = {
  params: Promise<{ module: string }>;
};

export default async function ModulePage({ params }: ModulePageProps) {
  const { module } = await params;
  const title = moduleNames[module];

  if (!title) {
    notFound();
  }

  return (
    <DssApplicationShell>
      <DesignScope revision="kanagawa">
      <div className="space-y-6">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-link">
            DSS Universe module
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-foreground">{title}</h1>
        </div>
        <EmptyState
          title={`${title} is ready for its vertical slice`}
          description="The shared shell, navigation and data foundations are active. Feature delivery continues in the next roadmap phase."
        />
      </div>
      </DesignScope>
    </DssApplicationShell>
  );
}
