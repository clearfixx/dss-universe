import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import {
  loadAccessGroup,
  loadAccessGroups,
  loadAccessMemberships,
} from "@/features/command-deck/access-groups-data";
import { AccessGroupsManager } from "@/features/command-deck/access-groups-manager";

export const metadata: Metadata = { title: "Групи доступу | Command Deck" };

type Props = {
  searchParams: Promise<{
    after?: string;
    group?: string;
    membersAfter?: string;
  }>;
};

export default async function AccessGroupsPage({ searchParams }: Props) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const { after, group, membersAfter } = await searchParams;
  let groups: Awaited<ReturnType<typeof loadAccessGroups>>;
  try {
    groups = await loadAccessGroups(after);
  } catch (error) {
    if (
      error instanceof Error &&
      /API request failed: (401|403)/.test(error.message)
    )
      notFound();
    throw error;
  }
  const selected = group
    ? (groups.find((item) => item.id === group) ??
      (await loadAccessGroup(group)))
    : (groups[0] ?? null);
  const memberships = selected
    ? await loadAccessMemberships(selected.id, membersAfter)
    : [];

  return (
    <CommandDeckFrame
      breadcrumbs={[
        { href: "/command-deck", label: "Command Deck" },
        { href: "/command-deck/settings", label: "Налаштування" },
        { label: "Групи доступу" },
      ]}
    >
      <AccessGroupsManager
        key={`${selected?.id ?? "none"}:${selected?.capabilities.includes("KNOWLEDGE_FORGE_GUARDIAN") ?? false}`}
        groups={groups}
        selected={selected}
        memberships={memberships}
        after={after}
        membersAfter={membersAfter}
        now={new Date().toISOString()}
      />
    </CommandDeckFrame>
  );
}
