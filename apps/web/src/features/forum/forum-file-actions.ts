"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-file-actions.ts
 *
 * 🎯 Purpose:
 * Taking an attached file (the API counts it) and reading who took it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cookies } from "next/headers";

import {
  DownloadForumFileDocument,
  ForumFileDownloadersDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function downloadForumFile(postId: string, mediaId: string) {
  return forumResult(async () => {
    const { data } = await getClient().mutate({
      mutation: DownloadForumFileDocument,
      variables: { postId, mediaId },
      context: await signedIn(),
    });
    if (!data) throw new Error("No download link.");
    return data.downloadForumFile;
  });
}

export async function readForumFileDownloaders(
  postId: string,
  mediaId: string,
) {
  return forumResult(async () => {
    const { data } = await getClient().query({
      query: ForumFileDownloadersDocument,
      variables: { postId, mediaId },
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    if (!data) throw new Error("No list.");
    return data.forumFileDownloaders;
  });
}
