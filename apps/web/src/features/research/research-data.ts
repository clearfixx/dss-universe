import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import {
  ResearchAudienceDocument,
  ResearchCatalogDocument,
  ResearchDiffDocument,
  ResearchHistoryDocument,
  ResearchOwnDraftDocument,
  ResearchOwnDraftsDocument,
  ResearchInteractionsDocument,
  ResearchInteractionSettingsDocument,
  ResearchPageByIdDocument,
  ResearchPageByRouteDocument,
  ResearchPageSubscribedDocument,
  ResearchPendingRevisionDocument,
  ResearchRelatedPagesDocument,
  ResearchReviewQueueDocument,
  ResearchSearchDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

async function authContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: `Bearer ${token}` } } : undefined;
}

async function requiredContext() {
  const context = await authContext();
  if (!context) throw new Error("AUTH_REQUIRED");
  return context;
}

export async function loadResearchCatalog(after?: string) {
  const result = await getClient().query({
    query: ResearchCatalogDocument,
    variables: { after, limit: 50, language: "uk" },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("RESEARCH_CATALOG_UNAVAILABLE");
  return result.data;
}

export async function loadResearchSearch(term: string, page: number) {
  const result = await getClient().query({
    query: ResearchSearchDocument,
    variables: { term, page, pageSize: 20 },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.search ?? null;
}

export const loadResearchPage = cache(
  async (language: string, slug: string) => {
    const result = await getClient().query({
      query: ResearchPageByRouteDocument,
      variables: { language, slug },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.researchPageByRoute ?? null;
  },
);

export async function loadResearchPageById(id: string) {
  const result = await getClient().query({
    query: ResearchPageByIdDocument,
    variables: { id },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchPage ?? null;
}

export async function loadResearchRelated(pageId: string) {
  const result = await getClient().query({
    query: ResearchRelatedPagesDocument,
    variables: { pageId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchRelatedPages ?? [];
}

export async function loadResearchInteractions(targetId: string) {
  const result = await getClient().query({
    query: ResearchInteractionsDocument,
    variables: { targetId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data;
}

export async function loadResearchOwnDrafts() {
  const result = await getClient().query({
    query: ResearchOwnDraftsDocument,
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchOwnDrafts ?? [];
}

export async function loadResearchOwnDraft(pageId: string) {
  const result = await getClient().query({
    query: ResearchOwnDraftDocument,
    variables: { pageId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchOwnDraft ?? null;
}

export async function loadResearchReviewQueue() {
  const result = await getClient().query({
    query: ResearchReviewQueueDocument,
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchReviewQueue ?? [];
}

export async function loadResearchPending(pageId: string, revisionId: string) {
  const result = await getClient().query({
    query: ResearchPendingRevisionDocument,
    variables: { pageId, revisionId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data;
}

export async function loadResearchHistory(pageId: string) {
  const result = await getClient().query({
    query: ResearchHistoryDocument,
    variables: { pageId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchRevisionHistory ?? [];
}

export async function loadResearchDiff(
  pageId: string,
  from: string,
  to: string,
) {
  const result = await getClient().query({
    query: ResearchDiffDocument,
    variables: { pageId, from, to },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchRevisionDiff ?? null;
}

export async function loadResearchAudience(pageId: string) {
  const result = await getClient().query({
    query: ResearchAudienceDocument,
    variables: { pageId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data;
}

export async function loadResearchInteractionSettings(pageId: string) {
  const result = await getClient().query({
    query: ResearchInteractionSettingsDocument,
    variables: { pageId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchInteractionSettings ?? null;
}

export async function loadResearchSubscribed(pageId: string) {
  const result = await getClient().query({
    query: ResearchPageSubscribedDocument,
    variables: { targetId: pageId },
    context: await requiredContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchTargetSubscribed ?? false;
}
