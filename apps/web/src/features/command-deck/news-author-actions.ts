"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-author-actions.ts
 *
 * 🎯 Purpose:
 * Command Deck › Новини: a bounded search of author candidates for the author
 * picker, called on demand after the editor types.
 *
 * ⚠️ Important:
 * The API requires a signed-in user with news.publish and enforces the bounds.
 * A refusal or an outage is returned as a ForumResult error for the picker to show.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cookies } from "next/headers";

import {
  ForumSignInRequired,
  forumResult,
  type ForumResult,
} from "@/features/forum/forum-errors";
import { NewsAuthorCandidatesDocument } from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

export type NewsAuthorChoice = Readonly<{
  id: string;
  username: string;
  displayName: string | null;
}>;

export type NewsAuthorPage = Readonly<{
  items: readonly NewsAuthorChoice[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}>;

export async function findNewsAuthors(input: {
  term: string;
  page: number;
}): Promise<ForumResult<NewsAuthorPage>> {
  return forumResult(async () => {
    const token = (await cookies()).get("dss_access_token")?.value;
    if (!token) throw new ForumSignInRequired();
    const result = await getClient().query({
      query: NewsAuthorCandidatesDocument,
      variables: { term: input.term, page: input.page, pageSize: 10 },
      context: { headers: { authorization: `Bearer ${token}` } },
      fetchPolicy: "no-cache",
    });
    const page = result.data?.newsAuthorCandidates;
    if (!page) throw new Error("NEWS_AUTHOR_CANDIDATES_UNAVAILABLE");
    return {
      items: page.items,
      total: page.total,
      page: page.page,
      pageSize: page.pageSize,
      totalPages: page.totalPages,
    };
  });
}
