import "server-only";

import {
  PrivateConversationDocument,
  PrivateConversationsDocument,
  PrivateMessagesDocument,
  MessageRecipientsDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { mentionAuthContext } from "@/features/notifications/mention-data";

async function context() {
  const value = await mentionAuthContext();
  if (!value) throw new Error("AUTH_REQUIRED");
  return value;
}

export async function loadConversations(after?: string) {
  const result = await getClient().query({
    query: PrivateConversationsDocument,
    variables: { after, limit: 20 },
    context: await context(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("CONVERSATIONS_UNAVAILABLE");
  return result.data.privateConversations;
}

export async function loadConversation(conversationId: string) {
  const result = await getClient().query({
    query: PrivateConversationDocument,
    variables: { conversationId },
    context: await context(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("CONVERSATION_UNAVAILABLE");
  return result.data.privateConversation;
}

export async function loadMessages(
  conversationId: string,
  beforeSequence?: number,
) {
  const result = await getClient().query({
    query: PrivateMessagesDocument,
    variables: { conversationId, beforeSequence, limit: 20 },
    context: await context(),
    fetchPolicy: "no-cache",
  });
  if (!result.data) throw new Error("MESSAGES_UNAVAILABLE");
  return result.data.privateMessages;
}

export async function searchMessageRecipients(search: string) {
  if (search.trim().length < 2) return [];
  const result = await getClient().query({
    query: MessageRecipientsDocument,
    variables: { search: search.trim() },
    context: await context(),
    fetchPolicy: "no-cache",
  });
  return result.data?.members.items ?? [];
}
