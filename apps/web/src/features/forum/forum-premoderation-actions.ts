"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-premoderation-actions.ts
 *
 * 🎯 Purpose:
 * Server actions of premoderation: queueing a held post, the author's own
 * submissions, the moderators' decisions and the forum setting.
 *
 * ⚠️ Important:
 * The API checks every right and rule.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";

import {
  ApproveForumSubmissionDocument,
  ForumPremoderationDocument,
  ForumSubmissionQueueDocument,
  MyForumSubmissionsDocument,
  RejectForumSubmissionDocument,
  ReviseForumSubmissionDocument,
  SetForumPremoderationDocument,
  SubmitForumReplyDocument,
  SubmitForumTopicDocument,
  WithdrawForumSubmissionDocument,
  type CreateForumReplyInput,
  type CreateForumTopicInput,
  type ForumTopicPollInput,
  type ForumPremoderationMode,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumClientHeaders } from "./forum-client-headers";
import {
  forumResult,
  ForumSignInRequired,
  type ForumResult,
} from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: `Bearer ${token}` } };
}

async function mutate<TData, TVariables extends Record<string, unknown>, R>(
  mutation: TypedDocumentNode<TData, TVariables>,
  variables: TVariables,
  pick: (data: TData) => R,
  context: () => Promise<{ headers: Record<string, string> }> = signedIn,
): Promise<ForumResult<R>> {
  return forumResult(async () => {
    const { data } = await getClient().mutate({
      mutation,
      variables,
      context: await context(),
    });
    if (!data) throw new Error("Premoderation mutation returned no data.");
    revalidatePath("/community", "layout");
    return pick(data);
  });
}

/** A held post keeps the author's address until a moderator decides. */
async function author() {
  const session = await signedIn();
  return {
    headers: { ...forumClientHeaders(await headers()), ...session.headers },
  };
}

export async function submitTopicForReview(
  input: CreateForumTopicInput,
  extras: { tagIds: string[]; poll: ForumTopicPollInput | null },
) {
  return mutate(
    SubmitForumTopicDocument,
    { input, ...extras },
    (d) => d.submitForumTopic,
    author,
  );
}

export async function submitReplyForReview(input: CreateForumReplyInput) {
  return mutate(
    SubmitForumReplyDocument,
    { input },
    (d) => d.submitForumReply,
    author,
  );
}

export async function reviseSubmission(id: string, documentJson: string) {
  return mutate(
    ReviseForumSubmissionDocument,
    { id, documentJson },
    (d) => d.reviseForumSubmission,
  );
}

export async function withdrawSubmission(id: string) {
  return mutate(
    WithdrawForumSubmissionDocument,
    { id },
    (d) => d.withdrawForumSubmission,
  );
}

export async function approveSubmission(id: string) {
  return mutate(
    ApproveForumSubmissionDocument,
    { id },
    (d) => d.approveForumSubmission,
  );
}

export async function rejectSubmission(id: string, reason: string) {
  return mutate(
    RejectForumSubmissionDocument,
    { id, reason },
    (d) => d.rejectForumSubmission,
  );
}

export async function savePremoderation(
  forumId: string,
  mode: ForumPremoderationMode,
  threshold: number,
) {
  return mutate(
    SetForumPremoderationDocument,
    { forumId, mode, threshold },
    (d) => d.setForumPremoderation,
  );
}

async function read<T>(query: () => Promise<T>): Promise<T | null> {
  try {
    return await query();
  } catch {
    return null;
  }
}

export async function loadMySubmissions(scope: {
  forumId?: string;
  topicId?: string;
}) {
  return read(async () => {
    const { data } = await getClient().query({
      query: MyForumSubmissionsDocument,
      variables: scope,
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.myForumSubmissions ?? null;
  });
}

export async function loadSubmissionQueue(limit = 5) {
  return read(async () => {
    const { data } = await getClient().query({
      query: ForumSubmissionQueueDocument,
      variables: { limit },
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.forumSubmissionQueue ?? null;
  });
}

export async function loadPremoderation(forumId: string) {
  return read(async () => {
    const { data } = await getClient().query({
      query: ForumPremoderationDocument,
      variables: { forumId },
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.forumPremoderation ?? null;
  });
}
