"use server";

import { revalidatePath } from "next/cache";
import {
  MarkAllNotificationsReadDocument,
  MarkNotificationReadDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { mentionAuthContext } from "./mention-data";

export async function markNotificationRead(kind: string, id: string) {
  const context = await mentionAuthContext();
  if (!context) throw new Error("AUTH_REQUIRED");
  await getClient().mutate({
    mutation: MarkNotificationReadDocument,
    variables: { kind, id },
    context,
  });
  revalidatePath("/notifications");
}

export async function markAllNotificationsRead() {
  const context = await mentionAuthContext();
  if (!context) throw new Error("AUTH_REQUIRED");
  await getClient().mutate({
    mutation: MarkAllNotificationsReadDocument,
    context,
  });
  revalidatePath("/notifications");
}
