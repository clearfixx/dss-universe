// One-off: wires counted downloads into the forum module and attachments.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/api/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
change("src/modules/forum/forum.module.ts", [
  ["import { ForumPostNetworkService }", "import { ForumFileDownloadsService } from './infrastructure/prisma-forum-file-downloads';\nimport { ForumFilesResolver } from './presentation/forum-files.resolver';\nimport { ForumPostNetworkService }"],
  ["    ForumPostMediaResolver,\n    ForumModerationService,", "    ForumPostMediaResolver,\n    ForumFileDownloadsService,\n    ForumFilesResolver,\n    ForumModerationService,"],
]);
change("src/modules/forum/presentation/forum-topics.resolver.ts", [
  ["    description: 'Null for guests: downloading needs an account.',\n  })\n  downloadUrl!: string | null;\n}",
   "    description:\n      'Pictures in the text only; attached files use downloadForumFile.',\n  })\n  downloadUrl!: string | null;\n  @Field({ description: 'False for guests: downloading needs an account.' })\n  canDownload!: boolean;\n  @Field(() => Int, { description: 'Downloads by others than the owner.' })\n  downloadCount!: number;\n  @Field({ description: 'The file owner and administrators.' })\n  canSeeDownloaders!: boolean;\n}"],
  ["    private readonly media?: ForumPostMedia,\n  ) {}\n\n  @ResolveField(() => [ForumPostAttachmentModel])",
   "    private readonly media?: ForumPostMedia,\n    @Optional()\n    private readonly downloads?: ForumFileDownloadsService,\n  ) {}\n\n  @ResolveField(() => [ForumPostAttachmentModel])"],
  ["    return [\n      ...(await this.media.attachments(\n        post.id,\n        { inline, attached },\n        ctx.req.user?.id ?? null,\n      )),\n    ];",
   "    const viewerId = ctx.req.user?.id ?? null;\n    const files = await this.media.attachments(\n      post.id,\n      { inline, attached },\n      viewerId,\n    );\n    const stats = attached.length\n      ? await this.downloads?.stats(viewerId, post, attached)\n      : undefined;\n    return files.map((file) => ({\n      ...file,\n      // A listed file is taken through downloadForumFile, which counts it.\n      downloadUrl: file.attached ? null : file.downloadUrl,\n      canDownload: file.attached && file.downloadUrl !== null,\n      downloadCount: stats?.counts.get(file.mediaId) ?? 0,\n      canSeeDownloaders: file.attached && (stats?.canSeeDownloaders ?? false),\n    }));"],
  ["import { ForumCommandError } from '../domain/errors/forum-command.error';", "import { ForumCommandError } from '../domain/errors/forum-command.error';\nimport { ForumFileDownloadsService } from '../infrastructure/prisma-forum-file-downloads';"],
]);
change("test/forum-media.e2e-spec.ts", [
  ["    const token = attachments[0].downloadUrl!.replace('/api/media/signed/', '');",
   "    expect(attachments[0]).toMatchObject({\n      downloadUrl: null,\n      canDownload: true,\n    });\n    const downloads = new ForumFileDownloadsService(\n      fixture.prisma,\n      topics,\n      viewers,\n      media,\n    );\n    const link = await downloads.download(s.author, post.id, own);\n    const token = link.replace('/api/media/signed/', '');"],
  ["    expect(guest.map(({ downloadUrl }) => downloadUrl)).toEqual([null, null]);",
   "    expect(guest.map(({ canDownload }) => canDownload)).toEqual([false, false]);\n    // The owner's own downloads are listed but not counted.\n    await downloads.download(replier, post.id, own);\n    await downloads.download(replier, post.id, own);\n    await downloads.download(s.author, post.id, own);\n    const stats = await downloads.stats(\n      replier,\n      { id: post.id, authorId: replier },\n      [own, shared],\n    );\n    expect(stats.counts.get(own)).toBe(2);\n    expect(stats.canSeeDownloaders).toBe(true);\n    const list = await downloads.downloaders(replier, post.id, own);\n    expect(list.total).toBe(2);\n    expect(\n      list.items.map(({ userId, count }) => [userId, count]).sort(),\n    ).toEqual(\n      [\n        [replier, 2],\n        [s.author, 2],\n      ].sort(),\n    );\n    await expect(\n      downloads.downloaders(s.author, post.id, own),\n    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });\n    await expect(\n      downloads.download(s.author, post.id, randomUUID()),\n    ).rejects.toMatchObject({ code: 'NOT_FOUND' });"],
]);
