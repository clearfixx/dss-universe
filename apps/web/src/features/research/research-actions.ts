"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  CreateResearchDraftDocument,
  PublishResearchRevisionDocument,
  CreateResearchCommentDocument,
  SetResearchVoteDocument,
  ClearResearchVoteDocument,
  RejectResearchRevisionDocument,
  RequestResearchChangesDocument,
  RollbackResearchPageDocument,
  SaveResearchDraftDocument,
  SelfPublishResearchDraftDocument,
  SetResearchInteractionSettingDocument,
  SetResearchPageAudienceDocument,
  StartResearchDraftDocument,
  SubmitResearchDraftDocument,
  SubscribeResearchPageDocument,
  UnsubscribeResearchPageDocument,
  type ResearchDecisionInput,
  type ResearchDraftInput,
  type ResearchInteractionSetting,
  type ResearchPageAudience,
  type ResearchRollbackInput,
  type ResearchSaveDraftInput,
  type ResearchSubmitInput,
  type ReactionKind,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

async function context() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new Error("Увійдіть, щоб працювати з Research Lab.");
  return { headers: { authorization: `Bearer ${token}` } };
}

function refresh(pageId?: string) {
  revalidatePath("/research");
  revalidatePath("/research/review");
  revalidatePath("/research/[language]/[slug]", "page");
  revalidatePath("/research/[language]/[slug]/history", "page");
  revalidatePath("/research/[language]/[slug]/diff", "page");
  if (pageId) revalidatePath(`/research/drafts/${pageId}`);
}

export async function createResearchDraft(input: ResearchDraftInput) {
  const result = await getClient().mutate({
    mutation: CreateResearchDraftDocument,
    variables: { input },
    context: await context(),
  });
  refresh(
    result.data?.createResearchDraft.pageId
      ? String(result.data.createResearchDraft.pageId)
      : undefined,
  );
  return result.data?.createResearchDraft ?? null;
}

export async function startResearchDraft(pageId: string) {
  const result = await getClient().mutate({
    mutation: StartResearchDraftDocument,
    variables: { pageId },
    context: await context(),
  });
  refresh(pageId);
  return result.data?.startResearchDraft ?? null;
}

export async function saveResearchDraft(input: ResearchSaveDraftInput) {
  const result = await getClient().mutate({
    mutation: SaveResearchDraftDocument,
    variables: { input },
    context: await context(),
  });
  refresh(String(input.pageId));
  return result.data?.saveResearchDraft ?? null;
}

export async function submitResearchDraft(
  input: ResearchSubmitInput,
  selfPublish = false,
) {
  const auth = await context();
  if (selfPublish) {
    const result = await getClient().mutate({
      mutation: SelfPublishResearchDraftDocument,
      variables: { input },
      context: auth,
    });
    refresh(String(input.pageId));
    return result.data?.selfPublishResearchDraft ?? null;
  }
  const result = await getClient().mutate({
    mutation: SubmitResearchDraftDocument,
    variables: { input },
    context: auth,
  });
  refresh(String(input.pageId));
  return result.data?.submitResearchDraft ?? null;
}

export async function decideResearchRevision(
  action: "publish" | "changes" | "reject",
  input: ResearchDecisionInput,
) {
  const auth = await context();
  if (action === "publish") {
    const result = await getClient().mutate({
      mutation: PublishResearchRevisionDocument,
      variables: { input },
      context: auth,
    });
    refresh(String(input.pageId));
    return result.data?.publishResearchRevision ?? null;
  }
  if (action === "changes") {
    const result = await getClient().mutate({
      mutation: RequestResearchChangesDocument,
      variables: { input },
      context: auth,
    });
    refresh(String(input.pageId));
    return result.data?.requestResearchChanges ?? null;
  }
  const result = await getClient().mutate({
    mutation: RejectResearchRevisionDocument,
    variables: { input },
    context: auth,
  });
  refresh(String(input.pageId));
  return result.data?.rejectResearchRevision ?? null;
}

export async function rollbackResearchPage(input: ResearchRollbackInput) {
  const result = await getClient().mutate({
    mutation: RollbackResearchPageDocument,
    variables: { input },
    context: await context(),
  });
  refresh(String(input.pageId));
  return result.data?.rollbackResearchPage ?? null;
}

export async function setResearchAudience(
  pageId: string,
  visibility: ResearchPageAudience,
  groupKeys: string[],
) {
  const result = await getClient().mutate({
    mutation: SetResearchPageAudienceDocument,
    variables: { pageId, visibility, groupKeys },
    context: await context(),
  });
  refresh(pageId);
  return result.data?.setResearchPageAudience ?? null;
}

export async function setResearchInteraction(
  pageId: string,
  setting: ResearchInteractionSetting,
  enabled: boolean,
) {
  const result = await getClient().mutate({
    mutation: SetResearchInteractionSettingDocument,
    variables: { pageId, setting, enabled },
    context: await context(),
  });
  refresh(pageId);
  return result.data?.setResearchInteractionSetting ?? null;
}

export async function setResearchSubscription(
  pageId: string,
  subscribe: boolean,
) {
  const auth = await context();
  if (subscribe) {
    const result = await getClient().mutate({
      mutation: SubscribeResearchPageDocument,
      variables: { targetId: pageId },
      context: auth,
    });
    refresh(pageId);
    return result.data?.subscribeResearchTarget ?? false;
  }
  const result = await getClient().mutate({
    mutation: UnsubscribeResearchPageDocument,
    variables: { targetId: pageId },
    context: auth,
  });
  refresh(pageId);
  return result.data?.unsubscribeResearchTarget ?? false;
}

export async function createResearchComment(
  targetId: string,
  body: string,
  path: string,
  parentId?: string,
) {
  const normalized = body.trim();
  if (!normalized) throw new Error("Напишіть коментар.");
  const result = await getClient().mutate({
    mutation: CreateResearchCommentDocument,
    variables: {
      input: { interactionTargetId: targetId, body: normalized, parentId },
    },
    context: await context(),
  });
  revalidatePath(path);
  return result.data?.createComment ?? null;
}

export async function setResearchVote(
  targetId: string,
  kind: ReactionKind | null,
  path: string,
) {
  const auth = await context();
  if (kind) {
    const result = await getClient().mutate({
      mutation: SetResearchVoteDocument,
      variables: { input: { interactionTargetId: targetId, kind } },
      context: auth,
    });
    revalidatePath(path);
    return result.data?.setReaction.summary ?? null;
  }
  const result = await getClient().mutate({
    mutation: ClearResearchVoteDocument,
    variables: { targetId },
    context: auth,
  });
  revalidatePath(path);
  return result.data?.clearReaction ?? null;
}
