"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Notifications
 * 📄 File: apps/web/src/features/notifications/mention-actions.ts
 *
 * 🎯 Purpose:
 * Marks the member's own mentions as read; the API checks ownership.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { revalidatePath } from "next/cache";

import {
  MarkAllMentionsReadDocument,
  MarkMentionReadDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { mentionAuthContext } from "./mention-data";

export async function markMentionRead(id: string): Promise<boolean> {
  const context = await mentionAuthContext();
  if (!context) return false;
  try {
    await getClient().mutate({
      mutation: MarkMentionReadDocument,
      variables: { id },
      context,
    });
  } catch {
    return false;
  }
  revalidatePath("/notifications");
  return true;
}

export async function markAllMentionsRead(): Promise<void> {
  const context = await mentionAuthContext();
  if (!context) return;
  await getClient().mutate({ mutation: MarkAllMentionsReadDocument, context });
  revalidatePath("/notifications");
}
