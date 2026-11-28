/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Notifications
 * 📄 File: apps/web/src/features/notifications/mention-data.ts
 *
 * 🎯 Purpose:
 * Server-side reads of the member's mention notifications.
 *
 * ⚠️ Important:
 * The unread counter sits in the header of every page, so its failure must
 * never break a page.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import {
  MyMentionsDocument,
  MyUnreadMentionCountDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

export async function mentionAuthContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: `Bearer ${token}` } } : undefined;
}

export async function loadMentions(page: number) {
  const result = await getClient().query({
    query: MyMentionsDocument,
    variables: { page },
    context: await mentionAuthContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.myMentions ?? null;
}

export const loadUnreadMentionCount = cache(async (): Promise<number> => {
  try {
    const context = await mentionAuthContext();
    if (!context) return 0;
    const result = await getClient().query({
      query: MyUnreadMentionCountDocument,
      context,
      fetchPolicy: "no-cache",
    });
    return result.data?.myUnreadMentionCount ?? 0;
  } catch {
    return 0;
  }
});
