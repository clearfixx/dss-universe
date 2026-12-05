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
import { cookies } from "next/headers";

import {
  ForumSignInRequired,
  forumResult,
  type ForumResult,
} from "@/features/forum/forum-errors";
import {
  ArchiveNewsDocument,
  SetNewsArticleAuthorDocument,
  UnpublishNewsDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

const PATH = "/command-deck/news";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

async function run(
  work: (context: { headers: { authorization: string } }) => Promise<unknown>,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    await work(await signedIn());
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
      context,
    }),
  );
}

export async function archiveNewsArticle(articleId: string) {
  return run((context) =>
    getClient().mutate({
      mutation: ArchiveNewsDocument,
      variables: { articleId },
      context,
    }),
  );
}

export async function changeNewsAuthor(articleId: string, authorId: string) {
  return run((context) =>
    getClient().mutate({
      mutation: SetNewsArticleAuthorDocument,
      variables: { articleId, authorId },
      context,
    }),
  );
}
