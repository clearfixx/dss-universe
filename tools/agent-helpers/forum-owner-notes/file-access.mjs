// One-off: owner/admin access to hidden content and counted file downloads.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/api/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to, all] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = all ? text.replaceAll(from, () => to) : text.replace(from, () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
const T = "src/modules/forum/infrastructure/prisma-forum-topics.ts";
change(T, [
  ["    await this.requireDocumentAccess(actorId, post.document);\n    await this.requireDocumentAccess(actorId, content.document);",
   "    const unlocked = viewer.seesAllCategories || post.authorId === actorId;\n    await this.requireDocumentAccess(actorId, post.document, unlocked);\n    await this.requireDocumentAccess(actorId, content.document, unlocked);"],
  ["    await this.requireDocumentAccess(actorId, content.document);\n", "    await this.requireDocumentAccess(actorId, content.document, true);\n", true],
  ["  /** Authors and editors must be able to read every hidden block they save. */\n  private async requireDocumentAccess(\n    actorId: string,\n    document: unknown,\n  ): Promise<void> {",
   "  /**\n   * Every saved hidden block must exist. Authors set any conditions, met or\n   * not, and administrators pass; other editors must be able to read each\n   * block, or saving would drop what they cannot see.\n   */\n  private async requireDocumentAccess(\n    actorId: string,\n    document: unknown,\n    unlocked: boolean,\n  ): Promise<void> {"],
  ["    if (view.gates.some((gate) => !gate.allowed)) {", "    if (!unlocked && view.gates.some((gate) => !gate.allowed)) {"],
  ["        this.redact(\n          this.postView(row, staff, notes.get(row.id) ?? [], viewer.subjectId),\n",
   "        this.redactFor(\n          viewer,\n          this.postView(row, staff, notes.get(row.id) ?? [], viewer.subjectId),\n"],
  ["  /** Server-side Content Gate redaction for the current viewer. */",
   "  /** The author and administrators read hidden content without conditions. */\n  private async redactFor(\n    viewer: ForumViewerFacts,\n    view: ForumPostView,\n    gateViewerId: string | null,\n  ): Promise<ForumPostView> {\n    if (\n      viewer.subjectId !== null &&\n      (viewer.seesAllCategories || view.authorId === viewer.subjectId)\n    ) {\n      return view;\n    }\n    return this.redact(view, gateViewerId);\n  }\n\n  /**\n   * One post exactly as the viewer reads it in its topic, for actions on its\n   * content (file downloads). Unknown or hidden → not found.\n   */\n  async readablePost(\n    viewerId: string,\n    postId: string,\n  ): Promise<ForumPostView> {\n    const row = await this.prisma.forumPost.findUnique({\n      where: { id: postId },\n    });\n    if (!row) this.notFound('Post');\n    const viewer = await this.viewers.read(viewerId, new Date());\n    const { topic, categoryId, forum } = await this.visibleTopic(\n      row.topicId,\n      viewer,\n    );\n    const staff =\n      topic.curatorId === viewerId ||\n      (await this.isModerator(viewer, categoryId, forum));\n    return this.redactFor(\n      viewer,\n      this.postView(row, staff, [], viewerId),\n      staff || atLeastRole(viewerRole(viewer), forum.gateViewRole)\n        ? viewerId\n        : null,\n    );\n  }\n\n  /** Server-side Content Gate redaction for the current viewer. */"],
]);
change("prisma/schema.prisma", [
  ["model ForumPostBookmark {", "/// Who downloaded an attached file of a post; one row per member and file.\nmodel ForumFileDownload {\n  postId  String\n  mediaId String\n  userId  String\n  count   Int      @default(1)\n  firstAt DateTime @default(now())\n  lastAt  DateTime @default(now())\n\n  user User      @relation(fields: [userId], references: [id], onDelete: Cascade)\n  post ForumPost @relation(fields: [postId], references: [id], onDelete: Cascade)\n\n  @@id([postId, mediaId, userId])\n  @@index([postId, mediaId, lastAt])\n  @@index([userId])\n  @@map(\"forum_file_downloads\")\n}\n\nmodel ForumPostBookmark {"],
]);
{
  const url = new URL("prisma/schema.prisma", root);
  let text = readFileSync(url, "utf8");
  for (const model of ["User", "ForumPost"]) {
    const re = new RegExp(`^model ${model} \{[\s\S]*?^(\s+)(\w+)(\s+)ForumPostBookmark\[\].*$`, "m");
    const m = text.match(re);
    if (!m) throw new Error(`no back relation in ${model}`);
    const at = m.index + m[0].length;
    text = text.slice(0, at) + `\n${m[1]}fileDownloads ForumFileDownload[]` + text.slice(at);
  }
  writeFileSync(url, text);
}
