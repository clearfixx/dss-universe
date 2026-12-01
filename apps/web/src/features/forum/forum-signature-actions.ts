"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-signature-actions.ts
 *
 * 🎯 Purpose:
 * Server actions of forum signatures: the member's text, the platform
 * switch and the ban of one member's signature.
 *
 * ⚠️ Important:
 * The API checks every right; failures come back as messages.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  BanForumSignatureDocument,
  ForumSignaturesEnabledDocument,
  LiftForumSignatureBanDocument,
  SetForumSignaturesEnabledDocument,
  UpdateForumSignatureDocument,
  ViewerForumSignatureDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function loadOwnSignature() {
  try {
    const { data } = await getClient().query({
      query: ViewerForumSignatureDocument,
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.viewerForumSignature ?? null;
  } catch {
    return null;
  }
}

export async function loadSignaturesEnabled(): Promise<boolean | null> {
  try {
    const { data } = await getClient().query({
      query: ForumSignaturesEnabledDocument,
      fetchPolicy: "no-cache",
    });
    return data?.forumSignaturesEnabled ?? null;
  } catch {
    return null;
  }
}

export async function saveOwnSignature(text: string) {
  return forumResult(async () => {
    const { data } = await getClient().mutate({
      mutation: UpdateForumSignatureDocument,
      variables: { text },
      context: await signedIn(),
    });
    return data?.updateForumSignature.text ?? "";
  });
}

export async function setSignaturesEnabled(enabled: boolean) {
  return forumResult(async () => {
    await getClient().mutate({
      mutation: SetForumSignaturesEnabledDocument,
      variables: { enabled },
      context: await signedIn(),
    });
    revalidatePath("/community", "layout");
    return enabled;
  });
}

/** `days` empty or "0" bans until someone lifts it. */
export async function banSignature(
  userId: string,
  reason: string,
  days: string,
) {
  const length = Number(days);
  return forumResult(async () => {
    await getClient().mutate({
      mutation: BanForumSignatureDocument,
      variables: {
        userId,
        reason,
        until:
          length > 0
            ? new Date(Date.now() + length * 86_400_000).toISOString()
            : null,
      },
      context: await signedIn(),
    });
    revalidatePath("/community", "layout");
    return true;
  });
}

export async function liftSignatureBan(userId: string) {
  return forumResult(async () => {
    await getClient().mutate({
      mutation: LiftForumSignatureBanDocument,
      variables: { userId },
      context: await signedIn(),
    });
    revalidatePath("/community", "layout");
    return true;
  });
}
