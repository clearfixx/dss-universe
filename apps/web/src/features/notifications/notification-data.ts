import "server-only";

import { cache } from "react";
import {
  MyNotificationsDocument,
  MyUnreadNotificationCountDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { mentionAuthContext } from "./mention-data";

export const NOTIFICATION_PAGE_SIZE = 20;

export async function loadNotifications(after?: string) {
  const context = await mentionAuthContext();
  if (!context) throw new Error("AUTH_REQUIRED");
  const result = await getClient().query({
    query: MyNotificationsDocument,
    variables: { after, limit: NOTIFICATION_PAGE_SIZE },
    context,
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("NOTIFICATIONS_UNAVAILABLE");
  return result.data.myNotifications;
}

export const loadUnreadNotificationCount = cache(async () => {
  try {
    const context = await mentionAuthContext();
    if (!context) return 0;
    const result = await getClient().query({
      query: MyUnreadNotificationCountDocument,
      context,
      fetchPolicy: "no-cache",
    });
    return result.data?.myUnreadNotificationCount ?? 0;
  } catch {
    return 0;
  }
});
