// One-off: the files block uses the counted download.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/web/src/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (typeof from === "string" ? !text.includes(from) : !from.test(text)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
change("graphql/operations/forum.graphql", [
  ["    attached\n    previewUrl\n    downloadUrl\n  }", "    attached\n    previewUrl\n    canDownload\n    downloadCount\n    canSeeDownloaders\n  }"],
]);
const F = "features/forum/forum-post-files.tsx";
change(F, [
  [" * The API lists only files the viewer may see and gives guests no download\n * link; this block only presents what arrived.", " * The API lists only files the viewer may see and issues links to members\n * only; this block presents what arrived."],
  ["  Download,\n", ""],
  ['import { forumFileUrl } from "./forum-file-url";', 'import { ForumFileDownload } from "./forum-file-download";\nimport { forumFileUrl } from "./forum-file-url";'],
  ["  files,\n  documentJson,\n}: {\n  files: readonly PostFile[];", "  postId,\n  files,\n  documentJson,\n}: {\n  postId: string;\n  files: readonly PostFile[];"],
  [/              \{file\.downloadUrl \? \([\s\S]*?\n              \) : \(\n                <Link/,
   "              {file.canDownload ? (\n                <ForumFileDownload\n                  postId={postId}\n                  mediaId={file.mediaId}\n                  filename={file.filename}\n                  count={file.downloadCount}\n                  canSeeDownloaders={file.canSeeDownloaders}\n                />\n              ) : (\n                <Link"],
]);
change("features/forum/forum-post-card.tsx", [
  ["<ForumPostFiles\n", "<ForumPostFiles\n            postId={post.id}\n"],
]);
const S = "features/forum/forum-post-files.spec.tsx";
change(S, [
  ['  downloadUrl: "/api/media/signed/token",\n};', "  canDownload: true,\n  downloadCount: 3,\n  canSeeDownloaders: false,\n};\n\nvi.mock(\"./forum-file-actions\", () => ({\n  downloadForumFile: vi.fn(),\n  readForumFileDownloaders: vi.fn(async () => ({\n    ok: true,\n    data: {\n      total: 1,\n      items: [\n        {\n          userId: \"u1\",\n          count: 2,\n          lastAt: \"2026-12-04T10:00:00.000Z\",\n          member: { username: \"reader\", displayName: null },\n        },\n      ],\n    },\n  })),\n}));"],
  ['    expect(\n      screen.getByRole("link", { name: /Завантажити/ }).getAttribute("href"),\n    ).toMatch(/^https?:\\/\\/[^/]+\\/api\\/media\\/signed\\/token$/);',
   '    expect(\n      screen.getByRole("button", { name: "Завантажити README.md" }),\n    ).toBeTruthy();\n    expect(screen.getByText("Завантажень: 3")).toBeTruthy();\n    expect(screen.queryByRole("button", { name: /Хто скачав/ })).toBeNull();'],
  ["files={[{ ...file, downloadUrl: null }]}", "files={[{ ...file, canDownload: false }]}"],
  ['  it("asks guests', '  it("shows the owner who downloaded, with profile links", async () => {\n    render(\n      <ForumPostFiles\n        postId="p1"\n        files={[{ ...file, canSeeDownloaders: true }]}\n      />,\n    );\n    fireEvent.click(screen.getByRole("button", { name: /Хто скачав/ }));\n    const link = await screen.findByRole("link", { name: "reader" });\n    expect(link.getAttribute("href")).toBe("/profile/reader");\n    expect(screen.getByText(/разів: 2/)).toBeTruthy();\n  });\n\n  it("asks guests'],
  ['import { render, screen } from "@testing-library/react";', 'import { fireEvent, render, screen } from "@testing-library/react";'],
  ['import { describe, expect, it } from "vitest";', 'import { describe, expect, it, vi } from "vitest";'],
]);
{
  const url = new URL(S, root);
  writeFileSync(url, readFileSync(url, "utf8").replaceAll("<ForumPostFiles files=", '<ForumPostFiles postId="p1" files=').replace(/<ForumPostFiles(\r?\n)(\s+)files=\{\[file\]\}/g, '<ForumPostFiles$1$2postId="p1"$1$2files={[file]}'));
}
