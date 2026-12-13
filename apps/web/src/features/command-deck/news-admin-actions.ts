"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-admin-actions.ts
 *
 * 🎯 Purpose:
 * Command Deck › Новини: take an article off publication, archive it and change
 * its author through the editorial API.
 *
 * ⚠️ Important:
 * The API decides every change (publishing permission, administrative role,
 * category limits) and records the author change in the audit log. Refusals
 * come back as ForumResult errors and are shown to the editor.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";
import { adminApolloContext } from "@/features/admin-elevation/admin-context";

import {
  forumResult,
  type ForumResult } from "@/features/forum/forum-errors";
import {
  ArchiveNewsDocument,
  SetNewsArticleAuthorDocument,
  UnpublishNewsDocument } from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

const PATH = "/command-deck/news";

async function run(
  work: (context: { headers: Record<string, string> }) => Promise<unknown>,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await work(await adminApolloContext());
    return null;
  });
  if (result.ok) revalidatePath(PATH);
  return result;
}

export async function unpublishNewsArticle(articleId: string) {
  return run((context) =>
    getClient().mutate({
      mutation: UnpublishNewsDocument,
      variables: { articleId },
      context }),
  );
}

export async function archiveNewsArticle(articleId: string) {
  return run((context) =>
    getClient().mutate({
      mutation: ArchiveNewsDocument,
      variables: { articleId },
      context }),
  );
}

export async function changeNewsAuthor(articleId: string, authorId: string) {
  return run((context) =>
    getClient().mutate({
      mutation: SetNewsArticleAuthorDocument,
      variables: { articleId, authorId },
      context }),
  );
}
