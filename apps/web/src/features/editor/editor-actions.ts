/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-actions.ts
 *
 * 🎯 Purpose:
 * Bridges editor file selection to the authenticated DSS Media upload flow.
 *
 * 🧠 Responsibilities:
 * • reads authentication only from the server-side session cookie;
 * • searches the actor's media and mentionable members (the browser holds no token);
 * • creates a policy-bound upload session through GraphQL;
 * • sends multipart bytes to the Media intake endpoint;
 * • returns lifecycle state without exposing access tokens to the browser.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

"use server";

import { cookies } from "next/headers";

import {
  CreateEditorContentGateDocument,
  RunEditorAiCommandDocument,
  InitiateEditorMediaUploadDocument,
  type ContentGateOperator,
  type ContentGateRequirementKind,
  type EditorAiCommand,
  EditorMediaDocument,
  EditorMentionSuggestionsDocument,
  type MediaLibraryInput,
  EditorMediaStatusDocument,
  type MediaStatus,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";
import { siteConfig } from "@/config/site.config";
import { EditorMediaAccessDocument } from "@/gql/graphql";

import { uploadMimeType, type EditorUploadMode } from "./editor-upload-model";

export type EditorUploadResult =
  | { ok: true; mediaId: string }
  | { ok: false; error: string };

export type EditorContentGateInput = {
  operator: ContentGateOperator;
  requirements: Array<{
    kind: ContentGateRequirementKind;
    threshold?: number;
    groupKey?: string;
  }>;
};

export type EditorAiCommandInput = {
  command: EditorAiCommand;
  profile: string;
  sourceText?: string;
  instruction?: string;
  language?: string;
  externalProcessingConfirmed: true;
};

export type EditorAiCommandSuggestion = {
  generationId: string;
  command: EditorAiCommand;
  generatedText: string;
  generatedContentLabel: string;
  model: string;
  requiresConfirmation: boolean;
};

/** The actor's own READY media. The browser cannot read the session token. */
export async function searchEditorMedia(input: MediaLibraryInput) {
  const authorization = await sessionHeaders();
  if (!authorization)
    return { ok: false as const, error: "SIGNED_OUT" as const };
  try {
    const { data } = await getClient().query({
      query: EditorMediaDocument,
      variables: { input },
      context: { headers: authorization },
      fetchPolicy: "no-cache",
    });
    return { ok: true as const, items: data?.editorMedia.items ?? [] };
  } catch {
    return { ok: false as const, error: "UNAVAILABLE" as const };
  }
}

export async function searchMentionMembers(search: string) {
  const authorization = await sessionHeaders();
  if (!authorization)
    return { ok: false as const, error: "SIGNED_OUT" as const };
  try {
    const { data } = await getClient().query({
      query: EditorMentionSuggestionsDocument,
      variables: {
        input: { page: 1, limit: 8, search, sort: "USERNAME_ASC" },
      },
      context: { headers: authorization },
      fetchPolicy: "no-cache",
    });
    return { ok: true as const, items: data?.members.items ?? [] };
  } catch {
    return { ok: false as const, error: "UNAVAILABLE" as const };
  }
}

async function sessionHeaders() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { authorization: `Bearer ${token}` } : null;
}

export async function runEditorAiCommand(
  input: EditorAiCommandInput,
): Promise<EditorAiCommandSuggestion> {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new Error("Authentication is required.");
  const result = await getClient().mutate({
    mutation: RunEditorAiCommandDocument,
    variables: { input },
    context: { headers: { authorization: `Bearer ${token}` } },
  });
  const suggestion = result.data?.runEditorAiCommand;
  if (!suggestion) throw new Error("DSS AI Core did not return a suggestion.");
  return {
    generationId: suggestion.generationId,
    command: suggestion.command,
    generatedText: suggestion.generatedText,
    generatedContentLabel: suggestion.generatedContentLabel,
    model: suggestion.model,
    requiresConfirmation: suggestion.requiresConfirmation,
  };
}

export async function createEditorContentGate(
  input: EditorContentGateInput,
): Promise<{ id: string }> {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new Error("Authentication is required.");
  const result = await getClient().mutate({
    mutation: CreateEditorContentGateDocument,
    variables: { input },
    context: { headers: { authorization: `Bearer ${token}` } },
  });
  const gate = result.data?.createContentGate;
  if (!gate) throw new Error("Content Gate was not created.");
  return { id: gate.id };
}

/**
 * Sends one file to Media intake. Failures are returned, not thrown: a thrown
 * server action loses its message in production.
 */
export async function uploadEditorMedia(
  mode: EditorUploadMode,
  formData: FormData,
  attachmentPolicy:
    | "attachment"
    | "news-attachment"
    | "news-cover"
    | "content-image" = "attachment",
): Promise<EditorUploadResult> {
  const file = formData.get("file");
  const mimeType = file instanceof File ? uploadMimeType(file.name, mode) : null;
  if (!(file instanceof File) || file.size === 0 || !mimeType) {
    return { ok: false, error: "Цей файл не можна завантажити." };
  }
  const authorization = await sessionHeaders();
  if (!authorization) {
    return { ok: false, error: "Сесія закінчилась. Увійдіть знову." };
  }
  const rejected = {
    ok: false as const,
    error: "Сервер не прийняв файл. Перевірте його тип і розмір.",
  };
  try {
    const result = await getClient().mutate({
      mutation: InitiateEditorMediaUploadDocument,
      variables: {
        input: {
          policyKey:
            mode === "image"
              ? attachmentPolicy === "news-cover"
                ? "news-cover"
                : "content-image"
              : mode === "video"
                ? "content-video"
                : attachmentPolicy,
          originalFilename: file.name,
          declaredMimeType: mimeType,
          declaredSize: file.size,
        },
      },
      context: { headers: authorization },
    });
    const session = result.data?.initiateMediaUpload;
    if (!session) return rejected;

    const body = new FormData();
    body.set("file", file);
    const response = await fetch(
      `${siteConfig.apiUrl}/media/uploads/${session.id}/content`,
      { method: "PUT", headers: authorization, body, cache: "no-store" },
    );
    if (!response.ok) return rejected;
    const { mediaId } = (await response.json()) as { mediaId?: string };
    return mediaId ? { ok: true, mediaId } : rejected;
  } catch {
    return rejected;
  }
}

/** Processing state of one of the actor's files; null when unavailable. */
export async function editorMediaStatus(
  mediaId: string,
): Promise<MediaStatus | null> {
  const authorization = await sessionHeaders();
  if (!authorization) return null;
  try {
    const { data } = await getClient().query({
      query: EditorMediaStatusDocument,
      variables: { mediaId },
      context: { headers: authorization },
      fetchPolicy: "no-cache",
    });
    return data?.editorMediaStatus ?? null;
  } catch {
    return null;
  }
}

/** Bytes travel through Media quarantine; the editor receives only a boarding pass. */

/**
 * A short-lived URL for a file the actor may read (owner or editor). Used for
 * previews of files that are not public yet; null when access is refused.
 */
export async function editorMediaPreviewUrl(
  mediaId: string,
  variantName = "content-640",
): Promise<string | null> {
  const authorization = await sessionHeaders();
  if (!authorization) return null;
  try {
    const { data } = await getClient().query({
      query: EditorMediaAccessDocument,
      variables: { mediaId, variantName },
      context: { headers: authorization },
      fetchPolicy: "no-cache",
    });
    const url = data?.mediaAccessUrl.url;
    if (!url) return null;
    return `${new URL(siteConfig.apiUrl).origin}${url}`;
  } catch {
    return null;
  }
}
