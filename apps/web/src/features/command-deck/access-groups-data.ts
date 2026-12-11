import "server-only";

import { cookies } from "next/headers";

import { apiClient } from "@/lib/api-client";

export type AccessGroupView = Readonly<{
  id: string;
  key: string;
  displayName: string;
  kind: "CUSTOM" | "PREMIUM";
  enabled: boolean;
  capabilities: readonly string[];
}>;

export type AccessMembershipView = Readonly<{
  id: string;
  groupId: string;
  subjectId: string;
  validFrom: string;
  validUntil: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
}>;

async function token(): Promise<string | undefined> {
  return (await cookies()).get("dss_access_token")?.value;
}

export async function loadAccessGroups(after?: string, limit = 50) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (after) params.set("after", after);
  return apiClient<AccessGroupView[]>(`/iam/access-groups?${params}`, {
    token: await token(),
    cache: "no-store",
  });
}

export async function loadAccessGroup(id: string) {
  return apiClient<AccessGroupView>(
    `/iam/access-groups/${encodeURIComponent(id)}`,
    { token: await token(), cache: "no-store" },
  );
}

export async function loadAccessMemberships(groupId: string, after?: string) {
  const params = new URLSearchParams({ limit: "50" });
  if (after) params.set("after", after);
  return apiClient<AccessMembershipView[]>(
    `/iam/access-groups/${encodeURIComponent(groupId)}/memberships?${params}`,
    { token: await token(), cache: "no-store" },
  );
}

/** The API owns the final permissions.manage decision. */
export async function canManageAccessGroups(): Promise<boolean> {
  try {
    await loadAccessGroups(undefined, 1);
    return true;
  } catch {
    return false;
  }
}
