import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import {
  ResearchAudienceDocument,
  ResearchCatalogDocument,
  ResearchDiffDocument,
  ResearchHistoryDocument,
  ResearchInternalLinksDocument,
  ResearchNavigationEntriesDocument,
  ResearchOwnDraftDocument,
  ResearchOwnDraftsDocument,
  ResearchInteractionsDocument,
  ResearchInteractionSettingsDocument,
  ResearchPageByIdDocument,
  ResearchPageByRouteDocument,
  ResearchPageContributorsDocument,
  ResearchPageSubscribedDocument,
  ResearchPendingRevisionDocument,
  ResearchRelatedPagesDocument,
  ResearchRepliesDocument,
  ResearchReviewQueueDocument,
  ResearchSearchDocument,
  ResearchSitemapDocument,
  ResearchViewerCapabilitiesDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

export const RESEARCH_CATALOG_PAGE_SIZE = 50;
export const RESEARCH_SEARCH_PAGE_SIZE = 20;

export const loadResearchViewerCapabilities = cache(async () => {
  const result = await getClient().query({
    query: ResearchViewerCapabilitiesDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return (
    result.data?.researchViewerCapabilities ?? {
      canReview: false,
      canModerate: false,
      canOrganize: false,
    }
  );
});

async function authContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: `Bearer ${token}` } } : undefined;
}

async function requiredContext() {
  const context = await authContext();
  if (!context) throw new Error("AUTH_REQUIRED");
  return context;
}

export async function loadResearchCatalog(
  after?: string,
  categoryId?: string,
  tagId?: string,
  technologyId?: string,
) {
  const result = await getClient().query({
    query: ResearchCatalogDocument,
    variables: {
      after,
      categoryId,
      tagId,
      technologyId,
      limit: RESEARCH_CATALOG_PAGE_SIZE,
    },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("RESEARCH_CATALOG_UNAVAILABLE");
  return result.data;
}

export async function loadResearchNavigation(language: string) {
  const result = await getClient().query({
    query: ResearchNavigationEntriesDocument,
    variables: { language },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchNavigationEntries ?? [];
}

export async function loadResearchSitemap(after?: string) {
  const result = await getClient().query({
    query: ResearchSitemapDocument,
    variables: { after, limit: RESEARCH_CATALOG_PAGE_SIZE },
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("RESEARCH_SITEMAP_UNAVAILABLE");
  return result.data.researchSitemap;
}

export async function loadResearchSearch(term: string, page: number) {
  const result = await getClient().query({
    query: ResearchSearchDocument,
    variables: { term, page, pageSize: RESEARCH_SEARCH_PAGE_SIZE },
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

export async function loadResearchInternalLinks(pageId: string) {
  const result = await getClient().query({
    query: ResearchInternalLinksDocument,
    variables: { pageId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchInternalLinks ?? [];
}

export const RESEARCH_CONTRIBUTOR_PAGE_SIZE = 10;

export async function loadResearchPageContributors(
  pageId: string,
  page: number,
) {
  const result = await getClient().query({
    query: ResearchPageContributorsDocument,
    variables: {
      pageId,
      offset: (page - 1) * RESEARCH_CONTRIBUTOR_PAGE_SIZE,
      limit: RESEARCH_CONTRIBUTOR_PAGE_SIZE,
    },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.researchPageContributors ?? null;
}

export async function loadResearchInteractions(targetId: string, page = 1) {
  const result = await getClient().query({
    query: ResearchInteractionsDocument,
    variables: { targetId, page },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data;
}

export async function loadResearchReplies(
  targetId: string,
  parentId: string,
  page = 1,
) {
  const result = await getClient().query({
    query: ResearchRepliesDocument,
    variables: { targetId, parentId, page },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.commentsForTarget ?? null;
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

export const RESEARCH_REVIEW_PAGE_SIZE = 50;

export async function loadResearchReviewQueue(offset = 0) {
  const result = await getClient().query({
    query: ResearchReviewQueueDocument,
    variables: { offset, limit: RESEARCH_REVIEW_PAGE_SIZE },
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
