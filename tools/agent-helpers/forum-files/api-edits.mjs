// One-off edit: signed links for referenced forum files. Run from the root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const media = "apps/api/src/modules/media/";

edit(media + "application/types/media-access-token.type.ts", [
  [
    "  expiresAt: number;\n};",
    "  expiresAt: number;\n  /** Set for links tied to a resource's file reference. */\n  referenceId?: string;\n};",
  ],
]);

edit(media + "application/services/media-url-signer.service.ts", [
  [
    `    now = new Date(),
  ): { token: string; payload: MediaAccessTokenPayload } {`,
    `    now = new Date(),
    options: { referenceId?: string; ttlSeconds?: number } = {},
  ): { token: string; payload: MediaAccessTokenPayload } {`,
  ],
  [
    "      expiresAt: Math.floor(now.getTime() / 1000) + SIGNED_URL_TTL_SECONDS,\n",
    `      expiresAt:
        Math.floor(now.getTime() / 1000) +
        (options.ttlSeconds ?? SIGNED_URL_TTL_SECONDS),
      ...(options.referenceId ? { referenceId: options.referenceId } : {}),
`,
  ],
  [
    "        typeof value.expiresAt !== 'number'\n",
    `        typeof value.expiresAt !== 'number' ||
        ('referenceId' in value && typeof value.referenceId !== 'string')
`,
  ],
]);

edit(media + "domain/repositories/media.repository.interface.ts", [
  [
    "  findDeliveryCandidate(",
    `  /** The file or variant behind an active reference to a READY file. */
  findReferencedDelivery(
    referenceId: string,
    mediaId: string,
    variantName: string,
  ): Promise<ReferencedDelivery | null>;
  findDeliveryCandidate(`,
  ],
  [
    "import type { MediaDeliveryCandidate }",
    "import type { ReferencedDelivery } from '../types/referenced-delivery.type';\nimport type { MediaDeliveryCandidate }",
  ],
]);

writeFileSync(
  media + "domain/types/referenced-delivery.type.ts",
  `import type { MediaStorageProvider } from '../enums/media-storage-provider.enum';

export type ReferencedDelivery = {
  storageProvider: MediaStorageProvider;
  bucket: string;
  storageKey: string;
  size: number;
  mimeType: string;
  checksum: string;
  /** The author's file name, for the original of a non-image file. */
  downloadName: string | null;
};
`,
);

edit(media + "infrastructure/repositories/prisma-media.repository.ts", [
  [
    "  async findDeliveryCandidate(",
    `  async findReferencedDelivery(
    referenceId: string,
    mediaId: string,
    variantName: string,
  ) {
    const reference = await this.prisma.mediaReference.findFirst({
      where: {
        id: referenceId,
        mediaId,
        removedAt: null,
        media: { status: MediaStatus.READY, deletedAt: null },
      },
      include: {
        media: { include: { variants: { where: { name: variantName } } } },
      },
    });
    if (!reference) return null;
    const original = variantName === 'original';
    const file = original ? reference.media : reference.media.variants[0];
    if (!file) return null;
    return {
      storageProvider: file.storageProvider as MediaStorageProvider,
      bucket: file.bucket,
      storageKey: file.storageKey,
      size: file.size,
      mimeType: file.mimeType,
      checksum: file.checksum,
      downloadName:
        original && reference.media.kind !== 'IMAGE'
          ? reference.media.originalFilename
          : null,
    };
  }

  async findDeliveryCandidate(`,
  ],
]);

edit(media + "application/services/media-delivery.service.ts", [
  [
    `    const payload = this.signer.verify(token);
`,
    `    const payload = this.signer.verify(token);
    if (payload.referenceId) {
      const file = await this.media.findReferencedDelivery(
        payload.referenceId,
        payload.mediaId,
        payload.variantName,
      );
      if (!file) throw new NotFoundException('Media variant not found.');
      return {
        content: await this.storage.readObject(file),
        mimeType: file.mimeType,
        checksum: file.checksum,
        ...(file.downloadName ? { originalFilename: file.downloadName } : {}),
      };
    }
`,
  ],
]);

edit(media + "presentation/http/media-delivery.controller.ts", [
  [
    `    response.setHeader('Cache-Control', 'private, no-store');
`,
    `    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (media.originalFilename) {
      response.setHeader(
        'Content-Disposition',
        \`attachment; filename*=UTF-8''\${encodeURIComponent(media.originalFilename)}\`,
      );
    }
`,
  ],
]);

edit(media + "media.module.ts", [
  [
    "import { MEDIA_APPEAL_SCREENSHOTS }",
    "import { MEDIA_REFERENCED_LINKS } from './contracts/referenced-links.contract';\nimport { PrismaReferencedLinks } from './infrastructure/repositories/prisma-referenced-links';\nimport { MEDIA_APPEAL_SCREENSHOTS }",
  ],
  [
    "    { provide: MEDIA_REFERENCED_FILES, useClass: PrismaReferencedFiles },\n",
    "    { provide: MEDIA_REFERENCED_FILES, useClass: PrismaReferencedFiles },\n    { provide: MEDIA_REFERENCED_LINKS, useClass: PrismaReferencedLinks },\n",
  ],
  [
    "    MEDIA_REFERENCED_FILES,\n  ],",
    "    MEDIA_REFERENCED_FILES,\n    MEDIA_REFERENCED_LINKS,\n  ],",
  ],
]);

edit(media + "index.ts", [
  [
    "export {\n  MEDIA_REFERENCED_FILES,",
    `export {
  MEDIA_REFERENCED_LINKS,
  type MediaReferencedLinks,
  type MediaReferencedLink,
  type MediaReferencedLinkQuery,
} from './contracts/referenced-links.contract';
export {
  MEDIA_REFERENCED_FILES,`,
  ],
]);

const forum = "apps/api/src/modules/forum/";
edit(forum + "infrastructure/forum-post-media.port.ts", [
  [
    `  mimeType: string;
  size: number;
  downloadUrl: string;
}>;`,
    `  mimeType: string;
  extension: string;
  size: number;
  checksumSha256: string;
  checksumMd5: string | null;
  /** Listed under the post, in its attached files block. */
  attached: boolean;
  /** An image to show: inline pictures, or the thumbnail of a file. */
  previewUrl: string | null;
  /** Null for guests: downloading needs an account. */
  downloadUrl: string | null;
}>;`,
  ],
  [
    `  /** Deliverable (public, READY, still referenced) files for a viewer-safe ID list. */
  attachments(
    postId: string,
    mediaIds: readonly string[],
  ): Promise<readonly ForumPostAttachment[]>;`,
    `  /**
   * READY files the post still references, for the IDs of the viewer-safe
   * document only. Library visibility does not matter: whoever reads the
   * block reads its files.
   */
  attachments(
    postId: string,
    files: Readonly<{
      inline: readonly string[];
      attached: readonly string[];
    }>,
    viewerId: string | null,
  ): Promise<readonly ForumPostAttachment[]>;`,
  ],
]);

edit(forum + "presentation/forum-topics.resolver.ts", [
  [
    `  @Field(() => Int) size!: number;
  @Field() downloadUrl!: string;
}`,
    `  @Field() extension!: string;
  @Field(() => Int) size!: number;
  @Field() checksumSha256!: string;
  @Field(() => String, { nullable: true }) checksumMd5!: string | null;
  @Field() attached!: boolean;
  @Field(() => String, { nullable: true }) previewUrl!: string | null;
  @Field(() => String, {
    nullable: true,
    description: 'Null for guests: downloading needs an account.',
  })
  downloadUrl!: string | null;
}`,
  ],
  [
    `    @Parent() post: ForumPostModel,
  ): Promise<ForumPostAttachmentModel[]> {
    if (!this.media || !post.documentJson) return [];
    const ids = collectEditorMediaIds(
      JSON.parse(post.documentJson) as Parameters<
        typeof collectEditorMediaIds
      >[0],
    );
    return ids.length ? [...(await this.media.attachments(post.id, ids))] : [];
  }`,
    `    @Parent() post: ForumPostModel,
    @Context() ctx: RequestContext,
  ): Promise<ForumPostAttachmentModel[]> {
    if (!this.media || !post.documentJson) return [];
    const document = JSON.parse(post.documentJson) as Parameters<
      typeof collectEditorMediaIds
    >[0];
    const inline = collectEditorMediaIds(document, ['mediaReference']);
    const attached = collectEditorMediaIds(document, ['attachment']);
    if (!inline.length && !attached.length) return [];
    return [
      ...(await this.media.attachments(
        post.id,
        { inline, attached },
        ctx.req.user?.id ?? null,
      )),
    ];
  }`,
  ],
]);

const adapter =
  "apps/api/src/composition/media-references/infrastructure/forum-post-media.adapter.ts";
let text = readFileSync(adapter, "utf8").replace(/\r\n/g, "\n");
const start = text.indexOf("  async attachments(");
if (start < 0) throw new Error("adapter attachments not found");
text =
  text.slice(0, start) +
  `  async attachments(
    postId: string,
    files: Readonly<{
      inline: readonly string[];
      attached: readonly string[];
    }>,
    viewerId: string | null,
  ): Promise<readonly ForumPostAttachment[]> {
    const mediaIds = [...new Set([...files.inline, ...files.attached])];
    const links = await this.links.describe({
      ...scope(postId),
      mediaIds,
      subjectId: viewerId ?? 'guest',
    });
    const byId = new Map(links.map((link) => [link.mediaId, link]));
    return mediaIds.flatMap((mediaId) => {
      const link = byId.get(mediaId);
      if (!link) return [];
      const inline = files.inline.includes(mediaId);
      return [
        {
          mediaId,
          filename: link.filename,
          mimeType: link.mimeType,
          extension: link.extension,
          size: link.size,
          checksumSha256: link.checksumSha256,
          checksumMd5: link.checksumMd5,
          attached: files.attached.includes(mediaId),
          // A picture placed in the text is shown to everyone who reads it;
          // a picture attached as a file shows only its reduced copy.
          previewUrl: !link.isImage
            ? null
            : inline
              ? link.originalUrl
              : link.thumbnailUrl,
          downloadUrl: viewerId ? link.originalUrl : null,
        },
      ];
    });
  }
}
`;
for (const [from, to] of [
  ["  MEDIA_PUBLIC_ATTACHMENT_READER,\n  type MediaAttachmentPolicy,\n  type MediaPublicAttachmentReader,", "  MEDIA_REFERENCED_LINKS,\n  type MediaAttachmentPolicy,\n  type MediaReferencedLinks,"],
  ["    @Inject(MEDIA_PUBLIC_ATTACHMENT_READER)\n    private readonly publicAttachments: MediaPublicAttachmentReader,", "    @Inject(MEDIA_REFERENCED_LINKS)\n    private readonly links: MediaReferencedLinks,"],
  ["public\n * attachment reader", "signed\n * file links"],
  [" * Scope is (ForumPost, postId, forum.post.media). Only public READY files are\n * delivered, exactly like News attachments.", " * Scope is (ForumPost, postId, forum.post.media). Files are delivered by\n * short-lived signed links, so private files follow the post's own access."],
]) {
  if (!text.includes(from)) throw new Error(`adapter: missing ${from}`);
  text = text.replace(from, () => to);
}
writeFileSync(adapter, text);

const spec = "apps/api/test/forum-media.e2e-spec.ts";
edit(spec, [
  [
    "import { PrismaPublicAttachmentReader } from '@api/modules/media/infrastructure/repositories/prisma-public-attachment.reader';\n",
    `import { MediaUrlSignerService } from '@api/modules/media/application/services/media-url-signer.service';
import { PrismaReferencedLinks } from '@api/modules/media/infrastructure/repositories/prisma-referenced-links';
import { PrismaMediaRepository } from '@api/modules/media/infrastructure/repositories/prisma-media.repository';
`,
  ],
  [
    "      new PrismaPublicAttachmentReader(fixture.prisma),\n",
    `      new PrismaReferencedLinks(fixture.prisma, signer),
`,
  ],
  [
    "    media = new ForumPostMediaAdapter(",
    `    signer = new MediaUrlSignerService({
      getOrThrow: () => 'forum-media-signing-secret',
    } as never);
    media = new ForumPostMediaAdapter(`,
  ],
  [
    "  let media: ForumPostMediaAdapter;\n",
    "  let media: ForumPostMediaAdapter;\n  let signer: MediaUrlSignerService;\n",
  ],
  [
    "references own and public READY files and delivers only public ones",
    "delivers referenced private and public files by signed links",
  ],
]);
let test = readFileSync(spec, "utf8");
const from = test.indexOf("    const resolver = new ForumPostMediaResolver(media);");
const to = test.indexOf(
  "  it('rejects files that are not ready or belong privately",
);
if (from < 0 || to < from) throw new Error("spec block not found");
test =
  test.slice(0, from) +
  `    const resolver = new ForumPostMediaResolver(media);
    const read = (ids: string[], viewerId: string | null) =>
      resolver.attachments(
        {
          id: post.id,
          documentJson: JSON.stringify(documentWith(ids)),
        } as never,
        { req: { user: viewerId ? ({ id: viewerId } as never) : undefined } },
      );
    const attachments = await read([own, shared], s.author);
    expect(attachments.map(({ mediaId }) => mediaId)).toEqual([own, shared]);
    expect(attachments[0]).toMatchObject({
      mimeType: 'application/pdf',
      size: 1234,
      attached: true,
      previewUrl: null,
    });
    const token = attachments[0].downloadUrl!.replace('/api/media/signed/', '');
    const payload = signer.verify(token);
    expect(payload).toMatchObject({ mediaId: own, subjectId: s.author });
    const files = new PrismaMediaRepository(fixture.prisma, {} as never);
    const open = () =>
      files.findReferencedDelivery(payload.referenceId!, own, 'original');
    await expect(open()).resolves.toMatchObject({
      downloadName: expect.stringMatching(/\\.pdf$/) as string,
    });
    // A link names one reference: it cannot be pointed at another file.
    await expect(
      files.findReferencedDelivery(payload.referenceId!, shared, 'original'),
    ).resolves.toBeNull();
    // Guests see the cards but get no way to download.
    const guest = await read([own, shared], null);
    expect(guest).toHaveLength(2);
    expect(guest.map(({ downloadUrl }) => downloadUrl)).toEqual([null, null]);
    // Files of blocks removed from the viewer's document are never listed.
    await expect(read([], s.author)).resolves.toEqual([]);
    // Taking the file out of the post revokes links already issued.
    await fixture.prisma.mediaReference.updateMany({
      where: { id: payload.referenceId! },
      data: { removedAt: new Date() },
    });
    await expect(open()).resolves.toBeNull();
  });

` +
  test.slice(to);
writeFileSync(spec, test);
