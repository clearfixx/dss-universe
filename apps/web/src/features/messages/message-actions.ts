"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  HidePrivateConversationDocument,
  MarkPrivateConversationReadDocument,
  ReportPrivateMessageDocument,
  SendPrivateMessageDocument,
  SetPrivateConversationMutedDocument,
  type PrivateMessageReportCategory,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { mentionAuthContext } from "@/features/notifications/mention-data";

async function context() {
  const value = await mentionAuthContext();
  if (!value) throw new Error("AUTH_REQUIRED");
  return value;
}

export async function sendMessage(
  recipientId: string,
  body: string,
  mediaIds: string[] = [],
) {
  const result = await getClient().mutate({
    mutation: SendPrivateMessageDocument,
    variables: { recipientId, body, mediaIds },
    context: await context(),
  });
  const sent = result.data?.sendPrivateMessage;
  if (!sent) throw new Error("Повідомлення не надіслано.");
  revalidatePath("/messages");
  revalidatePath(`/messages/${sent.conversationId}`);
  return sent.conversationId;
}

export async function markConversationRead(
  conversationId: string,
  throughSequence: number,
) {
  await getClient().mutate({
    mutation: MarkPrivateConversationReadDocument,
    variables: { conversationId, throughSequence },
    context: await context(),
  });
  revalidatePath("/messages");
  revalidatePath(`/messages/${conversationId}`);
}

export async function setConversationMuted(
  conversationId: string,
  muted: boolean,
) {
  await getClient().mutate({
    mutation: SetPrivateConversationMutedDocument,
    variables: { conversationId, muted },
    context: await context(),
  });
  revalidatePath("/messages");
  revalidatePath(`/messages/${conversationId}`);
}

export async function hideConversation(conversationId: string) {
  await getClient().mutate({
    mutation: HidePrivateConversationDocument,
    variables: { conversationId },
    context: await context(),
  });
  revalidatePath("/messages");
  redirect("/messages");
}

export async function reportMessage(
  messageId: string,
  category: PrivateMessageReportCategory,
  reason: string,
) {
  await getClient().mutate({
    mutation: ReportPrivateMessageDocument,
    variables: { messageId, category, reason },
    context: await context(),
  });
}

export async function reportMessageForm(messageId: string, formData: FormData) {
  const category = String(
    formData.get("category") ?? "OTHER",
  ) as PrivateMessageReportCategory;
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) throw new Error("Вкажіть причину скарги.");
  await reportMessage(messageId, category, reason);
}
