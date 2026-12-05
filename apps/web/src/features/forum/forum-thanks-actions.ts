"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-thanks-actions.ts
 *
 * 🎯 Purpose:
 * Thanking a forum post and taking the thanks back.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { SetForumPostThanksDocument } from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

export async function setForumPostThanks(
  postId: string,
  thanked: boolean,
  path: string,
) {
  return forumResult(async () => {
    const token = (await cookies()).get("dss_access_token")?.value;
    if (!token) throw new ForumSignInRequired();
    const { data } = await getClient().mutate({
      mutation: SetForumPostThanksDocument,
      variables: { postId, thanked },
      context: { headers: { authorization: `Bearer ${token}` } },
    });
    revalidatePath(path);
    return data?.setForumPostThanks ?? thanked;
  });
}
