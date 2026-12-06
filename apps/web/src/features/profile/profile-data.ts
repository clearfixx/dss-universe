/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Profile Frontend
 * 📄 File: apps/web/src/features/profile/profile-data.ts
 *
 * 🎯 Purpose:
 * Loads privacy-safe Phase 7 profile, wall, activity, settings and directory
 * projections for React Server Components.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import "server-only";

import { cookies } from "next/headers";

import {
  MembersDirectoryDocument,
  ForumMemberRolesDocument,
  ProfileGamificationDocument,
  ProfileSettingsDocument,
  ProfileWallDocument,
  PublicProfileDocument,
  UserActivityDocument,
  ViewerForumStatsDocument,
  type MembersDirectoryInput,
  type LeaderboardPeriod,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { loadSessionViewer } from "@/features/auth/session-data";

async function authorizationContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new Error("AUTHENTICATION_REQUIRED");
  return { headers: { authorization: `Bearer ${token}` } };
}

/** The profile stays readable when the forum cannot answer. */
async function loadForumDuties(userId: string, context: object) {
  try {
    const result = await getClient().query({
      query: ForumMemberRolesDocument,
      variables: { userId },
      context,
      fetchPolicy: "no-cache",
    });
    return result.data?.forumMemberRoles;
  } catch {
    return undefined;
  }
}

export async function loadPublicProfile(username: string) {
  // A cookie alone is not proof of identity. Invalid or revoked cookies
  // must not make otherwise public profiles inaccessible to guests.
  const viewer = await loadSessionViewer();
  const context = viewer ? await authorizationContext() : {};
  const profileResult = await getClient().query({
    query: PublicProfileDocument,
    variables: { username },
    context,
    fetchPolicy: "no-cache",
  });
  const profile = profileResult.data?.userByUsername;
  if (!profile) throw new Error("PROFILE_NOT_FOUND");

  const forumRoles = await loadForumDuties(profile.id, context);

  if (!viewer) {
    return {
      viewerId: "",
      forumRoles,
      profile,
      wall: undefined,
      activity: undefined,
      gamification: undefined,
    };
  }

  // Isolate optional widget failures; authorization of each projection
  // remains the responsibility of its API resolver.
  const [wallResult, activityResult, gamificationResult] =
    await Promise.allSettled([
      getClient().query({
        query: ProfileWallDocument,
        variables: {
          profileOwnerId: profile.id,
          pagination: { page: 1, limit: 10 },
        },
        context,
        fetchPolicy: "no-cache",
      }),
      getClient().query({
        query: UserActivityDocument,
        variables: {
          userId: profile.id,
          pagination: { page: 1, limit: 12 },
        },
        context,
        fetchPolicy: "no-cache",
      }),
      getClient().query({
        query: ProfileGamificationDocument,
        variables: { userId: profile.id },
        context,
        fetchPolicy: "no-cache",
      }),
    ]);

  return {
    viewerId: viewer.id,
    forumRoles,
    profile,
    wall:
      wallResult.status === "fulfilled"
        ? wallResult.value.data?.profileWall
        : undefined,
    activity:
      activityResult.status === "fulfilled"
        ? activityResult.value.data?.userActivity
        : undefined,
    gamification:
      gamificationResult.status === "fulfilled"
        ? gamificationResult.value.data
        : undefined,
  };
}

/**
 * Level and XP of the signed-in viewer for the personal menu. Returns null when
 * the projection is unavailable, so the menu can show an empty state instead.
 */
export async function loadViewerMenuProgress(userId: string) {
  try {
    const result = await getClient().query({
      query: ProfileGamificationDocument,
      variables: { userId },
      context: await authorizationContext(),
      fetchPolicy: "no-cache",
    });
    const level = result.data?.levelProgress;
    if (!level) return null;
    return {
      currentLevel: level.currentLevel,
      pointsIntoLevel: level.pointsIntoLevel,
      pointsNeeded: level.pointsNeeded,
      progressPercent: level.progressPercent,
    };
  } catch {
    return null;
  }
}

/** Public forum standing of the signed-in viewer for the personal menu. */
export async function loadViewerForumStats() {
  try {
    const result = await getClient().query({
      query: ViewerForumStatsDocument,
      context: await authorizationContext(),
      fetchPolicy: "no-cache",
    });
    const stats = result.data?.viewerForumStats;
    if (!stats) return null;
    return {
      postCount: stats.postCount,
      reputation: stats.reputation,
      level: stats.level,
    };
  } catch {
    return null;
  }
}

export async function loadProfileSettings() {
  const result = await getClient().query({
    query: ProfileSettingsDocument,
    context: await authorizationContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("SETTINGS_UNAVAILABLE");
  return result.data;
}

export async function loadMembersDirectory(
  input: MembersDirectoryInput,
  period: LeaderboardPeriod = "ALL_TIME",
) {
  const result = await getClient().query({
    query: MembersDirectoryDocument,
    variables: {
      input,
      leaderboardInput: { period, page: 1, limit: 3 },
    },
    context: await authorizationContext(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("MEMBERS_UNAVAILABLE");
  return result.data;
}

/**
 * 🔭 Profile data crosses one server-side airlock.
 * Browser components receive projections, never credentials.
 */
