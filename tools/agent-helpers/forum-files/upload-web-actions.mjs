// One-off edit: upload actions report outcomes instead of throwing, and the
// forum learns which sections take attachments. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}

const actions = "apps/web/src/features/editor/editor-actions.ts";
let text = readFileSync(actions, "utf8").replace(/\r\n/g, "\n");
const start = text.indexOf("export async function uploadEditorMedia(");
const end = text.indexOf("/** Bytes travel through Media quarantine");
if (start < 0 || end < 0) throw new Error("upload action not found");
text =
  text.slice(0, start) +
  `/**
 * Sends one file to Media intake. Failures are returned, not thrown: a thrown
 * server action loses its message in production.
 */
export async function uploadEditorMedia(
  mode: EditorUploadMode,
  formData: FormData,
): Promise<EditorUploadResult> {
  const file = formData.get("file");
  const mimeType = file instanceof File ? uploadMimeType(file.name) : null;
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
          policyKey: mode === "image" ? "content-image" : "attachment",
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
      \`\${siteConfig.apiUrl}/media/uploads/\${session.id}/content\`,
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

` +
  text.slice(end);
writeFileSync(actions, text);

edit(actions, [
  [
    `export type EditorUploadResult = {
  sessionId: string;
  filename: string;
  status: string;
};`,
    `export type EditorUploadResult =
  | { ok: true; mediaId: string }
  | { ok: false; error: string };`,
  ],
  [
    `  type MediaLibraryInput,
} from "@/gql/graphql";`,
    `  type MediaLibraryInput,
  EditorMediaStatusDocument,
  type MediaStatus,
} from "@/gql/graphql";`,
  ],
  [
    `import { siteConfig } from "@/config/site.config";`,
    `import { siteConfig } from "@/config/site.config";

import { uploadMimeType, type EditorUploadMode } from "./editor-upload-model";`,
  ],
]);

edit("apps/web/src/graphql/operations/editor-integrations.graphql", [
  [
    `query EditorMentionSuggestions`,
    `query EditorMediaStatus($mediaId: ID!) {
  editorMediaStatus(mediaId: $mediaId)
}

query EditorMentionSuggestions`,
  ],
]);

edit("apps/web/src/graphql/operations/forum.graphql", [
  [
    `      allowsGatedContent
      showCounts
      moderators {`,
    `      allowsGatedContent
      allowAttachments
      showCounts
      moderators {`,
  ],
  [
    `        allowsGatedContent
        showCounts
        moderators {`,
    `        allowsGatedContent
        allowAttachments
        showCounts
        moderators {`,
  ],
]);
