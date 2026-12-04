/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/command-deck-data.ts
 *
 * 🎯 Purpose:
 * Server loaders for Command Deck › Community Hub: the full section tree
 * with settings, hub counters, sanction policy, point rules, a section's
 * role matrix and its moderators.
 *
 * ⚠️ Important:
 * Server only. The API decides access (structure managers); pages also
 * guard with the Command Deck access check.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cookies } from "next/headers";

import { toForumError } from "@/features/forum/forum-errors";

import {
  AdminAccountBansDocument,
  AdminStaticPageDocument,
  AdminStaticPagesDocument,
  AdminBanAppealsDocument,
  AdminCommunityRulesDocument,
  type BanAppealStatus,
  CommandDeckCommunityHubDocument,
  CommandDeckModeratorsDocument,
  CommandDeckRankingDocument,
  CommandDeckSupermoderatorsDocument,
  CommandDeckSectionAccessDocument,
  AdminUsersPageDocument,
  AdminUserDetailDocument,
  AdminActiveAccountBanDocument,
  AdminUserGamificationDocument,
  ManagedNewsCategoriesDocument,
  NewsCategoryAudienceOptionsDocument,
  EditorialNewsDocument,
  NewsAuthorsByIdsDocument,
} from "@/gql/graphql";
import { apiClient } from "@/lib/api-client";
import { getClient } from "@/lib/apollo/rsc-client";

async function authContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: `Bearer ${token}` } } : undefined;
}

export async function loadCommunityHubAdmin() {
  const result = await getClient().query({
    query: CommandDeckCommunityHubDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("COMMUNITY_HUB_ADMIN_UNAVAILABLE");
  return result.data;
}

export async function loadSectionAccess(
  scope: { categoryId: string } | { forumId: string },
) {
  const result = await getClient().query({
    query: CommandDeckSectionAccessDocument,
    variables: {
      categoryId: "categoryId" in scope ? scope.categoryId : null,
      forumId: "forumId" in scope ? scope.forumId : null,
    },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.forumSectionAccess ?? null;
}

export async function loadCategoryModerators(categoryId: string) {
  const result = await getClient().query({
    query: CommandDeckModeratorsDocument,
    variables: { categoryId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.forumCategoryModerators ?? [];
}

export type CommunityHubAdmin = Awaited<
  ReturnType<typeof loadCommunityHubAdmin>
>;
export type AdminCategory = CommunityHubAdmin["forumCategories"][number];
export type AdminForum = AdminCategory["forums"][number];
export type AdminSectionAccess = NonNullable<
  Awaited<ReturnType<typeof loadSectionAccess>>
>;
export type AdminModerator = Awaited<
  ReturnType<typeof loadCategoryModerators>
>[number];

/**
 * Supermoderators (P1 C02): members of the roles that hold
 * forum.moderate.all (admin, owner), de-duplicated. Read-only.
 */
export async function loadSupermoderators() {
  const result = await getClient().query({
    query: CommandDeckSupermoderatorsDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  const all = [
    ...(result.data?.admins.items ?? []),
    ...(result.data?.owners.items ?? []),
  ];
  return [...new Map(all.map((member) => [member.id, member])).values()];
}

export type Supermoderator = Awaited<
  ReturnType<typeof loadSupermoderators>
>[number];

/** Numbered community rules (moderation.rules.manage). */
export async function loadCommunityRules() {
  const result = await getClient().query({
    query: AdminCommunityRulesDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.communityRules ?? [];
}

/** Appeals of permanent bans (moderation.bans.manage). */
export async function loadBanAppeals(status: BanAppealStatus, page: number) {
  const result = await getClient().query({
    query: AdminBanAppealsDocument,
    variables: { status, page },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.banAppeals ?? { total: 0, items: [] };
}

export async function loadActiveBans(page: number) {
  const result = await getClient().query({
    query: AdminAccountBansDocument,
    variables: { page },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.accountBans ?? { total: 0, items: [] };
}

/** Static pages (cms.pages.manage). */
export async function loadStaticPages() {
  const result = await getClient().query({
    query: AdminStaticPagesDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.adminStaticPages ?? [];
}

/** Null when the page does not exist. */
export async function loadStaticPage(id: string) {
  try {
    const result = await getClient().query({
      query: AdminStaticPageDocument,
      variables: { id },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.adminStaticPage ?? null;
  } catch (error) {
    if (toForumError(error).code === "NOT_FOUND") return null;
    throw error;
  }
}

/** «Гарячі» settings and recent topics for the preview (P1 C04). */
export async function loadRankingAdmin() {
  const result = await getClient().query({
    query: CommandDeckRankingDocument,
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return {
    settings: result.data?.forumRankingSettings ?? null,
    topics: result.data?.forumDiscoverTopics.items ?? [],
  };
}

export type RankingAdmin = Awaited<ReturnType<typeof loadRankingAdmin>>;

/** Command Deck › Користувачі (users.read). */
export async function loadAdminUsers(page: number) {
  const result = await getClient().query({
    query: AdminUsersPageDocument,
    variables: { pagination: { page, limit: 20 } },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.adminUsers ?? { total: 0, totalPages: 1, items: [] };
}

/** Command Deck › Користувачі › account (users.read). Null when unavailable. */
export async function loadAdminUser(id: string) {
  try {
    const result = await getClient().query({
      query: AdminUserDetailDocument,
      variables: { id },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.adminUser ?? null;
  } catch {
    return null;
  }
}

/** Active ban of an account, used to lift it from the edit page. */
export async function loadActiveAccountBanId(subjectId: string) {
  const result = await getClient().query({
    query: AdminActiveAccountBanDocument,
    variables: { subjectId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.activeAccountBan?.id ?? null;
}

async function accessToken(): Promise<string | undefined> {
  return (await cookies()).get("dss_access_token")?.value;
}

export type RoleCatalogItem = Readonly<{ id: string; name: string; label: string }>;

/** IAM role catalog (roles.read). */
export async function loadRoleCatalog(): Promise<RoleCatalogItem[]> {
  const roles = await apiClient<RoleCatalogItem[]>("/iam/roles", {
    token: await accessToken(),
    cache: "no-store",
  });
  return roles.map(({ id, name, label }) => ({ id, name, label }));
}

/** Role ids assigned to one user (users.read). */
export async function loadUserRoleIds(userId: string): Promise<string[]> {
  const summary = await apiClient<{ roles: Array<{ id: string }> }>(
    `/iam/user-access/${userId}`,
    { token: await accessToken(), cache: "no-store" },
  );
  return summary.roles.map((role) => role.id);
}

/** Command Deck › account gamification (users.accounts.manage). */
export async function loadAdminUserGamification(userId: string) {
  const result = await getClient().query({
    query: AdminUserGamificationDocument,
    variables: { userId },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("GAMIFICATION_UNAVAILABLE");
  return result.data.adminUserGamification;
}

/** News categories with counters, plus the roles and groups an audience can use. */
export async function loadNewsCategoryAdmin() {
  const [categories, audience] = await Promise.all([
    getClient().query({
      query: ManagedNewsCategoriesDocument,
      context: await authContext(),
      fetchPolicy: "no-cache",
    }),
    getClient().query({
      query: NewsCategoryAudienceOptionsDocument,
      context: await authContext(),
      fetchPolicy: "no-cache",
    }),
  ]);
  if (!categories.data || !audience.data)
    throw new Error("NEWS_CATEGORY_ADMIN_UNAVAILABLE");
  return {
    categories: categories.data.managedNewsCategories,
    audience: audience.data.newsCategoryAudienceOptions,
  };
}

/** One page of every News article for editors, newest first from the API. */
export async function loadNewsEditorialList(page: number) {
  const result = await getClient().query({
    query: EditorialNewsDocument,
    variables: { input: { page, pageSize: 20 } },
    context: await authContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("NEWS_EDITORIAL_UNAVAILABLE");
  return result.data.editorialNews;
}

/**
 * Display labels of the current authors of the listed articles. Non-blocking: when the
 * lookup fails the list still renders, with "Автор недоступний" for those rows.
 */
export async function loadNewsAuthorLabels(
  ids: readonly string[],
): Promise<Record<string, string>> {
  if (!ids.length) return {};
  try {
    const result = await getClient().query({
      query: NewsAuthorsByIdsDocument,
      variables: { ids: [...new Set(ids)] },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return Object.fromEntries(
      (result.data?.newsAuthorsByIds ?? []).map((author) => [
        author.id,
        author.displayName
          ? author.displayName + " (" + author.username + ")"
          : author.username,
      ]),
    );
  } catch {
    return {};
  }
}
