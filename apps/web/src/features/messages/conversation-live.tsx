"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markConversationRead } from "./message-actions";

export function ConversationLive({
  conversationId,
  unread,
  throughSequence,
}: {
  conversationId: string;
  unread: number;
  throughSequence: number;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!unread || !throughSequence) return;
    void markConversationRead(conversationId, throughSequence)
      .then(() => router.refresh())
      .catch(() => {});
  }, [conversationId, unread, throughSequence, router]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
