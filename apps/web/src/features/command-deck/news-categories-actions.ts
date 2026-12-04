"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-categories-actions.ts
 *
 * 🎯 Purpose:
 * Command Deck › Новини › Категорії: create and update News categories through
 * the API contract.
 *
 * ⚠️ Important:
 * The API decides who may manage categories (news.taxonomy.manage and the
 * administrative role) and validates the hierarchy, slugs and audience keys.
 * Refusals come back as ForumResult errors and are shown, never hidden.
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
  CreateNewsCategoryDocument,
  UpdateNewsCategoryDocument,
  type NewsCategoryInput,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

const PATH = "/command-deck/news/categories";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

/** Creates a category, or updates it when `id` is given. */
export async function saveNewsCategory(
  id: string | null,
  input: NewsCategoryInput,
): Promise<ForumResult<null>> {
  const result = await forumResult(async () => {
    const context = await signedIn();
    if (id)
      await getClient().mutate({
        mutation: UpdateNewsCategoryDocument,
        variables: { id, input },
        context,
      });
    else
      await getClient().mutate({
        mutation: CreateNewsCategoryDocument,
        variables: { input },
        context,
      });
    return null;
  });
  if (result.ok) revalidatePath(PATH);
  return result;
}
