"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-report-actions.ts
 *
 * 🎯 Purpose:
 * Server actions for filing and dismissing post reports.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  DismissForumPostReportsDocument,
  ForumAutoHideThresholdDocument,
  SetForumAutoHideThresholdDocument,
  ReportForumPostDocument,
  type ForumReportCategory,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function reportForumPost(
  postId: string,
  category: ForumReportCategory,
  comment: string,
) {
  const result = await forumResult(async () => {
    await getClient().mutate({
      mutation: ReportForumPostDocument,
      variables: { postId, category, comment: comment.trim() || null },
      context: await signedIn(),
    });
    return true;
  });
  // The general conflict text would not say what happened here.
  return !result.ok && result.error.code === "CONFLICT"
    ? {
        ok: false as const,
        error: {
          code: result.error.code,
          message: "Ви вже поскаржилися на цей допис.",
        },
      }
    : result;
}

/** How many reporters hide a post; null when it cannot be read. */
export async function loadAutoHideThreshold(): Promise<number | null> {
  try {
    const { data } = await getClient().query({
      query: ForumAutoHideThresholdDocument,
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.forumAutoHideThreshold ?? null;
  } catch {
    return null;
  }
}

export async function saveAutoHideThreshold(threshold: number) {
  return forumResult(async () => {
    await getClient().mutate({
      mutation: SetForumAutoHideThresholdDocument,
      variables: { threshold },
      context: await signedIn(),
    });
    revalidatePath("/command-deck/community-hub");
    return true;
  });
}

export async function dismissForumPostReports(postId: string) {
  return forumResult(async () => {
    await getClient().mutate({
      mutation: DismissForumPostReportsDocument,
      variables: { postId },
      context: await signedIn(),
    });
    revalidatePath("/community", "layout");
    return true;
  });
}
