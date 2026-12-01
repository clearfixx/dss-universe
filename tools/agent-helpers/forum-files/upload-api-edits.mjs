// One-off edit: let the owner follow a file from intake to READY.
// Run from the repository root.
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

edit(media + "presentation/graphql/models/media-upload-session.model.ts", [
  [
    `  @Field()
  status!: string;
`,
    `  @Field()
  status!: string;

  @Field(() => String, {
    nullable: true,
    description: 'The media created from the accepted content.',
  })
  mediaId!: string | null;
`,
  ],
]);

edit(
  media + "presentation/graphql/mappers/media-upload-session-graphql.mapper.ts",
  [
    [
      `      status: session.status,
`,
      `      status: session.status,
      mediaId:
        typeof session.metadata?.mediaId === 'string'
          ? session.metadata.mediaId
          : null,
`,
    ],
  ],
);

edit(media + "application/services/media-library.service.ts", [
  [
    `  metrics(actor: AuthenticatedUser) {`,
    `  /** Processing state of the actor's own file; others stay invisible. */
  async ownStatus(
    actor: AuthenticatedUser,
    mediaId: string,
  ): Promise<MediaStatus> {
    const media = await this.media.findById(mediaId);
    if (!media || media.ownerId !== actor.id || media.isDeleted) {
      throw new NotFoundException('Media was not found.');
    }
    return media.status;
  }

  metrics(actor: AuthenticatedUser) {`,
  ],
  [
    `  Injectable,
} from '@nestjs/common';`,
    `  Injectable,
  NotFoundException,
} from '@nestjs/common';`,
  ],
]);

edit(media + "presentation/graphql/resolvers/media.resolver.ts", [
  [
    `  @Query(() => MediaLibraryMetricsModel)`,
    `  @Query(() => MediaStatus)
  editorMediaStatus(
    @AuthUser() user: AuthenticatedUser,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ): Promise<MediaStatus> {
    return this.library.ownStatus(user, mediaId);
  }

  @Query(() => MediaLibraryMetricsModel)`,
  ],
  [
    `import { MediaJobService }`,
    `import { MediaStatus } from '../enums/media-graphql.enums';
import { MediaJobService }`,
  ],
]);

edit(media + "application/services/media-library.service.spec.ts", [
  [
    `describe('MediaLibraryService', () => {`,
    `describe('MediaLibraryService own status', () => {
  const findById = jest.fn();
  const service = new MediaLibraryService({ findById } as never);
  const actor = { id: 'owner-1', permissions: [] } as never;

  it('reports the state of the actor’s own file without library rights', async () => {
    findById.mockResolvedValue({ ownerId: 'owner-1', status: 'PROCESSING' });
    await expect(service.ownStatus(actor, 'm1')).resolves.toBe('PROCESSING');
  });

  it.each([
    null,
    { ownerId: 'someone-else', status: 'READY' },
    { ownerId: 'owner-1', status: 'READY', isDeleted: true },
  ])('hides a file that is not the actor’s to follow', async (found) => {
    findById.mockResolvedValue(found);
    await expect(service.ownStatus(actor, 'm1')).rejects.toThrow('not found');
  });
});

describe('MediaLibraryService', () => {`,
  ],
]);

edit(media + "presentation/http/media-upload.controller.ts", [
  [
    `import { FileInterceptor } from '@nestjs/platform-express';`,
    `import { FileInterceptor } from '@nestjs/platform-express';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';`,
  ],
]);

// Browsers send filenames as UTF-8; multer reads them as latin1 by default.
edit(media + "presentation/http/media-upload.controller.ts", [
  [
    `      limits: { files: 1, fileSize: MAX_MULTIPART_FILE_SIZE },`,
    `      limits: { files: 1, fileSize: MAX_MULTIPART_FILE_SIZE },
      // Without it a Cyrillic filename never matches its upload session.
      defParamCharset: 'utf8',
    } as MulterOptions & { defParamCharset: string }),`,
  ],
  [
    `      defParamCharset: 'utf8',
    } as MulterOptions & { defParamCharset: string }),
    }),`,
    `      defParamCharset: 'utf8',
    } as MulterOptions & { defParamCharset: string }),`,
  ],
]);
