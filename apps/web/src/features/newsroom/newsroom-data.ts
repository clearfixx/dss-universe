import "server-only";

import { cookies } from "next/headers";

import {
  EditorialNewsDocument,
  NewsCalendarDocument,
  NewsEditorialAccessDocument,
  NewsCategoriesDocument,
  NewsEditorialArticleDocument,
  type NewsArticleStatus,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

async function authContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new Error("AUTH_REQUIRED");
  return { headers: { authorization: `Bearer ${token}` } };
}

export async function loadEditorialNews(statuses?: NewsArticleStatus[]) {
  const result = await getClient().query({
    query: EditorialNewsDocument,
    variables: { input: { page: 1, pageSize: 50, statuses } },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.editorialNews ?? null;
}

export async function loadEditorialArticle(articleId: string) {
  const result = await getClient().query({
    query: NewsEditorialArticleDocument,
    variables: { articleId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.newsEditorialArticle ?? null;
}

/** Active categories for the editor's selector; empty when unavailable. */
export async function loadNewsCategories() {
  try {
    const result = await getClient().query({
      query: NewsCategoriesDocument,
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.newsCategories ?? [];
  } catch {
    return [];
  }
}

/** Every News item that goes live inside [from, to), for the calendar. */
export async function loadNewsCalendar(from: Date, to: Date) {
  try {
    const result = await getClient().query({
      query: NewsCalendarDocument,
      variables: { from: from.toISOString(), to: to.toISOString() },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.newsCalendar ?? [];
  } catch {
    return [];
  }
}

/** What the viewer may do with planning and review; denied when unavailable. */
export async function loadNewsEditorialAccess() {
  const denied = { canPublish: false, canReview: false };
  try {
    const result = await getClient().query({
      query: NewsEditorialAccessDocument,
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.newsEditorialAccess ?? denied;
  } catch {
    return denied;
  }
}
