// One-off: «Подякувати» — schema, read model, wiring, web and tests.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (typeof from === "string" ? !text.includes(from) : !from.test(text)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, typeof to === "function" ? to : () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
change("api/prisma/schema.prisma", [
  ["  forumFileDownloads      ForumFileDownload[]", "  forumFileDownloads      ForumFileDownload[]\n  forumPostThanks         ForumPostThanks[]"],
  ["  fileDownloads ForumFileDownload[]", "  fileDownloads ForumFileDownload[]\n  thanks        ForumPostThanks[]"],
  ["model ForumPostBookmark {", "/// «Подякувати»: not a vote, it changes no rating, reputation or points.\nmodel ForumPostThanks {\n  postId    String\n  userId    String\n  createdAt DateTime @default(now())\n\n  user User      @relation(fields: [userId], references: [id], onDelete: Cascade)\n  post ForumPost @relation(fields: [postId], references: [id], onDelete: Cascade)\n\n  @@id([postId, userId])\n  @@index([userId])\n  @@map(\"forum_post_thanks\")\n}\n\nmodel ForumPostBookmark {"],
]);
change("api/src/modules/forum/infrastructure/forum-post-erasure.ts", [
  ["  await tx.forumFileDownload.deleteMany({ where: { postId } });", "  await tx.forumFileDownload.deleteMany({ where: { postId } });\n  await tx.forumPostThanks.deleteMany({ where: { postId } });"],
]);
change("api/src/modules/forum/infrastructure/prisma-forum-read-models.ts", [
  ["  /** Which of the posts the viewer has saved. */", "  /** Who thanked each post, first thanks first. */\n  async postThanks(\n    postIds: readonly string[],\n  ): Promise<Map<string, string[]>> {\n    const map = new Map<string, string[]>();\n    if (postIds.length === 0) return map;\n    const rows = await this.prisma.forumPostThanks.findMany({\n      where: { postId: { in: [...postIds] } },\n      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],\n      select: { postId: true, userId: true },\n    });\n    for (const { postId, userId } of rows) {\n      const list = map.get(postId);\n      if (list) list.push(userId);\n      else map.set(postId, [userId]);\n    }\n    return map;\n  }\n\n  /** Which of the posts the viewer has saved. */"],
]);
const R = "api/src/modules/forum/presentation/forum-read-models.resolver.ts";
change(R, [
  ["        bookmarks: new DataLoader(async (postIds) => {", "        thanks: new DataLoader(async (postIds) => {\n          const map = await this.reads.postThanks(postIds);\n          return postIds.map((id) => map.get(id) ?? []);\n        }),\n        bookmarks: new DataLoader(async (postIds) => {"],
  [/\n(\s+)bookmarks: DataLoader<string, boolean>;/, (m, indent) => `\n${indent}thanks: DataLoader<string, string[]>;${m}`],
  ["  @ResolveField(() => Boolean, {\n    description: 'The signed-in viewer saved this post.',", "  @ResolveField(() => ForumPostThanksModel)\n  async thanks(\n    @Parent() post: ForumPostModel,\n    @Context() ctx: RequestContext,\n  ) {\n    const ids = await this.loaders.for(ctx).thanks.load(post.id);\n    const cards = await Promise.all(ids.map((id) => this.card(ctx, id)));\n    return {\n      total: ids.length,\n      viewerThanked: ids.includes(ctx.req.user?.id ?? ''),\n      members: cards.filter((card) => card !== null),\n    };\n  }\n\n  @ResolveField(() => Boolean, {\n    description: 'The signed-in viewer saved this post.',"],
  ["@Resolver(() => ForumPostRevisionModel)", "@Resolver(() => ForumPostRevisionModel)"],
]);
change(R, [
  [/\n@Resolver\(\(\) => ForumPostModel\)/, (m) => `\n@ObjectType('ForumPostThanks')\nclass ForumPostThanksModel {\n  @Field(() => Int) total!: number;\n  @Field() viewerThanked!: boolean;\n  @Field(() => [ForumMemberModel]) members!: ForumMemberModel[];\n}\n${m}`],
]);
change("api/src/modules/forum/forum.module.ts", [
  ["import { ForumPostNetworkService }", "import { ForumThanksService } from './infrastructure/prisma-forum-thanks';\nimport { ForumThanksResolver } from './presentation/forum-thanks.resolver';\nimport { ForumPostNetworkService }"],
  ["    ForumFilesResolver,\n", "    ForumFilesResolver,\n    ForumThanksService,\n    ForumThanksResolver,\n"],
]);
change("api/test/forum-media.e2e-spec.ts", [
  ["  it('shows guests only the preview of an image attached as a file'", "  it('keeps one thanks per member and none for oneself', async () => {\n    const s = await scene();\n    const thanks = new ForumThanksService(fixture.prisma, topics);\n    const [post] = (await topics.posts(s.author, s.topic.id, 1, 20)).items;\n    const reader = await user();\n    await thanks.set(reader, post.id, true);\n    await thanks.set(reader, post.id, true);\n    const reads = new PrismaForumReadModels(fixture.prisma);\n    expect((await reads.postThanks([post.id])).get(post.id)).toEqual([reader]);\n    await expect(thanks.set(s.author, post.id, true)).rejects.toMatchObject({\n      code: 'ACCESS_DENIED',\n    });\n    await thanks.set(reader, post.id, false);\n    expect((await reads.postThanks([post.id])).size).toBe(0);\n  });\n\n  it('shows guests only the preview of an image attached as a file'"],
  ["import { ForumPostMediaResolver }", "import { ForumThanksService } from '@api/modules/forum/infrastructure/prisma-forum-thanks';\nimport { PrismaForumReadModels } from '@api/modules/forum/infrastructure/prisma-forum-read-models';\nimport { ForumPostMediaResolver }"],
]);
change("web/src/graphql/operations/forum.graphql", [
  ["  viewerBookmarked\n", "  viewerBookmarked\n  thanks {\n    total\n    viewerThanked\n    members {\n      id\n      username\n      displayName\n      avatarUrl\n    }\n  }\n"],
]);
