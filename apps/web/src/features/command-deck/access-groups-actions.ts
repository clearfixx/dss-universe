"use server";

import { revalidatePath } from "next/cache";
import { adminMutationHeaders } from "@/features/admin-elevation/admin-context";
import { cookies } from "next/headers";

import { apiClient } from "@/lib/api-client";

type Result<T = unknown> =
  | Readonly<{ ok: true; data: T }>
  | Readonly<{ ok: false; error: string }>;

const PATH = "/command-deck/access-groups";
const GUARDIAN = "KNOWLEDGE_FORGE_GUARDIAN";

async function mutate<T>(
  endpoint: string,
  method: string,
  body: object,
): Promise<Result<T>> {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) return { ok: false, error: "Увійдіть, щоб керувати групами." };
  try {
    const data = await apiClient<T>(endpoint, {
      method,
      headers: await adminMutationHeaders(),
      body: JSON.stringify(body),
      cache: "no-store" });
    revalidatePath(PATH);
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      error: "Дію відхилено. Перевірте права й дані та спробуйте ще раз." };
  }
}

export async function createAccessGroup(input: {
  key: string;
  displayName: string;
  guardian: boolean;
}): Promise<Result<{ id: string }>> {
  const key = input.key.trim();
  const displayName = input.displayName.trim();
  if (
    !/^[a-z][a-z0-9-]{0,63}$/.test(key) ||
    !displayName ||
    displayName.length > 96
  ) {
    return { ok: false, error: "Перевірте ключ і назву групи." };
  }
  return mutate("/iam/access-groups", "POST", {
    key,
    displayName,
    capabilities: input.guardian ? [GUARDIAN] : [] });
}

export async function setAccessGroupGuardian(
  groupId: string,
  enabled: boolean,
): Promise<Result> {
  return mutate(
    `/iam/access-groups/${encodeURIComponent(groupId)}/capabilities`,
    "PUT",
    {
      capabilities: enabled ? [GUARDIAN] : [] },
  );
}

export async function grantAccessMembership(input: {
  groupId: string;
  subjectId: string;
  validUntil?: string;
}): Promise<Result> {
  if (!/^[0-9a-f-]{36}$/i.test(input.subjectId)) {
    return { ok: false, error: "Вкажіть ID користувача у форматі UUID." };
  }
  return mutate(
    `/iam/access-groups/${encodeURIComponent(input.groupId)}/memberships`,
    "POST",
    {
      subjectId: input.subjectId,
      ...(input.validUntil ? { validUntil: input.validUntil } : {}) },
  );
}

export async function revokeAccessMembership(
  membershipId: string,
  reason: string,
): Promise<Result> {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > 500) {
    return { ok: false, error: "Вкажіть причину до 500 символів." };
  }
  return mutate(
    `/iam/access-groups/memberships/${encodeURIComponent(membershipId)}/revoke`,
    "POST",
    { reason: trimmed },
  );
}
