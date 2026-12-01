"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bookmark-actions.ts
 *
 * 🎯 Purpose:
 * Saving and removing a forum post bookmark, and the member's list.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  MyForumBookmarksDocument,
  SetForumPostBookmarkDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function setForumBookmark(postId: string, saved: boolean) {
  return forumResult(async () => {
    const { data } = await getClient().mutate({
      mutation: SetForumPostBookmarkDocument,
      variables: { postId, saved },
      context: await signedIn(),
    });
    revalidatePath("/community/following");
    return data?.setForumPostBookmark ?? saved;
  });
}

/** Null when the list cannot be read. */
export async function loadForumBookmarks(page: number, limit: number) {
  try {
    const { data } = await getClient().query({
      query: MyForumBookmarksDocument,
      variables: { page, limit },
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.myForumBookmarks ?? null;
  } catch {
    return null;
  }
}
