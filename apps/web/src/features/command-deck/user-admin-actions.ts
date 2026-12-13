"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-admin-actions.ts
 *
 * 🎯 Purpose:
 * Sanctions issued from the Command Deck users list: permanent account ban
 * and read-only mode with a reason and an expiry date.
 *
 * ⚠️ Important:
 * The API checks the permission of each sanction; this
 * file only forwards the call with the viewer's token.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { adminApolloContext } from "@/features/admin-elevation/admin-context";
import { cookies } from "next/headers";

import {
  ForumSignInRequired,
  forumResult,
  type ForumResult } from "@/features/forum/forum-errors";
import {
  IssueAccountBanDocument,
  IssueModerationReadOnlyForUserDocument,
  UpdateAdminUserDocument,
  SetAdminUserPasswordDocument,
  ChangeAdminUserEmailDocument } from "@/gql/graphql";
import { apiClient } from "@/lib/api-client";
import { getClient } from "@/lib/apollo/rsc-client";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function banUserAccount(input: {
  subjectId: string;
  ruleId: string;
  comment: string;
}): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: IssueAccountBanDocument,
      variables: {
        input: {
          subjectId: input.subjectId,
          ruleId: input.ruleId,
          comment: input.comment } },
      context: await adminApolloContext() });
    return null;
  });
  if (result.ok) revalidatePath("/command-deck/users");
  return result;
}

export async function setUserReadOnly(input: {
  subjectId: string;
  reason: string;
  expiresAt: string;
}): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: IssueModerationReadOnlyForUserDocument,
      variables: { input },
      context: await signedIn() });
    return null;
  });
  if (result.ok) revalidatePath("/command-deck/users");
  return result;
}

export type AdminUserEditInput = Readonly<{
  username?: string;
  displayName?: string;
  bio?: string;
  location?: string;
  website?: string;
  technologies?: string[];
  interests?: string[];
  status?: "ACTIVE" | "DEACTIVATED";
}>;

/** Profile fields and ACTIVE / DEACTIVATED status (users.accounts.manage). */
export async function updateUserAccount(
  userId: string,
  input: AdminUserEditInput,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: UpdateAdminUserDocument,
      variables: { id: userId, input },
      context: await adminApolloContext() });
    return null;
  });
  if (result.ok) revalidatePath(`/command-deck/users/${userId}`);
  return result;
}

/**
 * Grants and revokes the roles that differ from the current assignment.
 * Each change is one IAM request; the first failure stops the rest.
 */
export async function setUserRoles(
  userId: string,
  nextRoleIds: readonly string[],
  currentRoleIds: readonly string[],
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    const token = (await cookies()).get("dss_access_token")?.value;
    if (!token) throw new ForumSignInRequired();
    const toGrant = nextRoleIds.filter((id) => !currentRoleIds.includes(id));
    const toRevoke = currentRoleIds.filter((id) => !nextRoleIds.includes(id));
    for (const roleId of toGrant) {
      await apiClient(`/iam/user-access/${userId}/roles`, {
        method: "POST",
        token,
        body: JSON.stringify({ roleId }),
        cache: "no-store" });
    }
    for (const roleId of toRevoke) {
      await apiClient(`/iam/user-access/${userId}/roles/${roleId}`, {
        method: "DELETE",
        token,
        cache: "no-store" });
    }
    return null;
  });
  if (result.ok) revalidatePath(`/command-deck/users/${userId}`);
  return result;
}

/** Sets a new password; the API revokes the account's sessions. */
export async function setUserPassword(
  userId: string,
  password: string,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: SetAdminUserPasswordDocument,
      variables: { userId, input: { password } },
      context: await adminApolloContext() });
    return null;
  });
  if (result.ok) revalidatePath(`/command-deck/users/${userId}`);
  return result;
}

/** Changes the login email; the API revokes sessions and the old proof. */
export async function changeUserEmail(
  userId: string,
  email: string,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: ChangeAdminUserEmailDocument,
      variables: { userId, input: { email } },
      context: await adminApolloContext() });
    return null;
  });
  if (result.ok) revalidatePath(`/command-deck/users/${userId}`);
  return result;
}
