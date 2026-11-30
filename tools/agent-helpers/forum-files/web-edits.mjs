// One-off edit: the post card shows the attached files block. Run from root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const web = "apps/web/src/";

edit(web + "graphql/operations/forum.graphql", [
  [
    `    mimeType
    size
    downloadUrl
  }`,
    `    mimeType
    extension
    size
    checksumSha256
    checksumMd5
    attached
    previewUrl
    downloadUrl
  }`,
  ],
]);

edit(web + "features/forum/forum-document.tsx", [
  [
    `  /** The post's files the viewer may open, for inline images and links. */
  files?: ReadonlyArray<{ mediaId: string; downloadUrl: string }>;`,
    `  /** The post's files, for pictures placed in the text. */
  files?: ReadonlyArray<{
    mediaId: string;
    attached: boolean;
    previewUrl?: string | null;
  }>;`,
  ],
  [
    `  const fileUrl = (mediaId: string) =>
    files.find((file) => file.mediaId === mediaId)?.downloadUrl ?? null;`,
    `  // Attached files render nothing here: they are listed under the post.
  const fileUrl = (mediaId: string) => {
    const path = files.find((file) => file.mediaId === mediaId)?.previewUrl;
    return path ? forumFileUrl(path) : null;
  };`,
  ],
  [
    'import { ForumQuoteBlock } from "./forum-quote-block";',
    'import { forumFileUrl } from "./forum-file-url";\nimport { ForumQuoteBlock } from "./forum-quote-block";',
  ],
]);

const card = web + "features/forum/forum-post-card.tsx";
let text = readFileSync(card, "utf8").replace(/\r\n/g, "\n");
const start = text.indexOf("          {post.attachments.length ? (");
const end = text.indexOf("          {post.staffNotes.map(");
if (start < 0 || end < start) throw new Error("card block not found");
text =
  text.slice(0, start) +
  "          <ForumPostFiles files={post.attachments} />\n\n" +
  text.slice(end);
text = text
  .replace("EyeOff, Paperclip, Trash2", "EyeOff, Trash2")
  .replace(
    'import { ForumStaffNote } from "./forum-staff-note";',
    'import { ForumPostFiles } from "./forum-post-files";\nimport { ForumStaffNote } from "./forum-staff-note";',
  );
writeFileSync(card, text);
