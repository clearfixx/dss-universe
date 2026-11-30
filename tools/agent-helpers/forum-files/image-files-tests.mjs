// One-off edit: tests for images attached as files. Run from the root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const services = "apps/api/src/modules/media/application/services/";

edit("apps/worker/test/local-media-file.processor.spec.ts", [
  [
    `  it("rejects a storage key that escapes the uploads root", async () => {`,
    `  const attachedImageJob = (size: number): MediaProcessingJob => ({
    mediaId: "media-2",
    uploadSessionId: "session-2",
    ownerId: "owner",
    policyKey: "attachment",
    storageProvider: "LOCAL",
    bucket: "media",
    temporaryKey: "temporary/owner/photo",
    destinationKey: "media/owner/media-2/original.jpg",
    originalFilename: "photo.jpg",
    mimeType: "image/jpeg",
    size,
    checksum: "a".repeat(64),
    scanRequired: false,
    processingKind: "PASSTHROUGH",
    variants: [
      {
        name: "content-640",
        storageKey: "media/owner/media-2/variants/content-640.webp",
        width: 640,
        fit: "inside",
      },
    ],
    queuedAt: new Date().toISOString(),
  });

  it("keeps an attached photo byte for byte and strips only its preview", async () => {
    root = await mkdtemp(join(tmpdir(), "dss-media-worker-"));
    const source = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .withExif({ IFD0: { Copyright: "metadata-marker" } })
      .jpeg()
      .toBuffer();
    await mkdir(join(root, "temporary/owner"), { recursive: true });
    await writeFile(join(root, "temporary/owner/photo"), source);
    const job = attachedImageJob(source.length);

    const result = await new LocalMediaFileProcessor(root).transform(job);

    expect(await readFile(join(root, job.destinationKey))).toEqual(source);
    expect(result.original).toMatchObject({
      mimeType: "image/jpeg",
      size: source.length,
      checksum: createHash("sha256").update(source).digest("hex"),
      checksumMd5: createHash("md5").update(source).digest("hex"),
    });
    expect(result.variants).toMatchObject([
      { name: "content-640", width: 640, height: 480 },
    ]);
    const preview = await readFile(join(root, job.variants[0]!.storageKey));
    expect((await sharp(preview).metadata()).exif).toBeUndefined();
    expect(preview.includes("metadata-marker")).toBe(false);
  });

  it("keeps an undecodable attached image as a download without preview", async () => {
    root = await mkdtemp(join(tmpdir(), "dss-media-worker-"));
    const source = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    await mkdir(join(root, "temporary/owner"), { recursive: true });
    await writeFile(join(root, "temporary/owner/photo"), source);
    const job = attachedImageJob(source.length);

    const result = await new LocalMediaFileProcessor(root).transform(job);

    expect(result.variants).toEqual([]);
    expect(await readFile(join(root, job.destinationKey))).toEqual(source);
  });

  it("rejects a storage key that escapes the uploads root", async () => {`,
  ],
  [
    `import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";`,
    `import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";`,
  ],
]);

edit(services + "media-binary-upload.service.spec.ts", [
  [
    `  it('rejects a payload whose actual size differs from the declaration', async () => {`,
    `  it('keeps an attached image as a document with a separate preview', async () => {
    sessions.findOwned.mockResolvedValue({
      ...SESSION,
      originalFilename: 'photo.jpg',
      declaredMimeType: 'image/jpeg',
    });
    mimeInspection.inspect.mockReturnValue('image/jpeg');

    await service.accept(
      'owner-1',
      SESSION.id,
      {
        buffer: CONTENT,
        size: CONTENT.length,
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      },
      new Date('2026-07-18T12:05:00.000Z'),
    );

    expect(queueAdd).toHaveBeenCalledWith(
      'process-media-upload.v1',
      expect.objectContaining({
        processingKind: 'PASSTHROUGH',
        destinationKey: expect.stringMatching(/original\.jpg$/) as string,
        variants: [expect.objectContaining({ name: 'content-640' })],
      }),
      expect.anything(),
    );
    expect(media.create).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'DOCUMENT', mimeType: 'image/jpeg' }),
    );
  });

  it('rejects a payload whose actual size differs from the declaration', async () => {`,
  ],
]);

edit(services + "media-upload-policy.service.spec.ts", [
  [
    `  it.each([`,
    `  it('accepts an image attached as a file without turning it into a picture', () => {
    expect(
      service.validate({
        policyKey: 'attachment',
        originalFilename: 'photo.PNG',
        declaredMimeType: 'image/png',
        declaredSize: 6 * 1024 * 1024,
      }),
    ).toMatchObject({ policy: { kind: MediaKind.DOCUMENT } });
  });

  it.each([`,
  ],
]);

edit("apps/api/test/forum-media.e2e-spec.ts", [
  [
    `  it('hides a gated file’s id and name`,
    `  it('shows guests only the preview of an image attached as a file', async () => {
    const s = await scene();
    const photo = await file(s.author, 'PRIVATE');
    await fixture.prisma.media.update({
      where: { id: photo },
      data: { mimeType: 'image/jpeg', extension: 'jpg' },
    });
    await fixture.prisma.mediaVariant.create({
      data: {
        mediaId: photo,
        name: 'content-640',
        storageProvider: 'LOCAL',
        bucket: 'forum-media-fixture',
        storageKey: randomUUID(),
        mimeType: 'image/webp',
        extension: 'webp',
        size: 10,
        checksum: 'preview',
      },
    });
    const post = await topics.reply(s.author, {
      topicId: s.topic.id,
      documentJson: JSON.stringify([photo]),
      replyToNumber: null,
      quotedNumbers: [],
    });
    const [card] = await new ForumPostMediaResolver(media).attachments(
      {
        id: post.id,
        documentJson: JSON.stringify(documentWith([photo])),
      } as never,
      { req: { user: undefined } },
    );
    expect(card.downloadUrl).toBeNull();
    const payload = signer.verify(
      card.previewUrl!.replace('/api/media/signed/', ''),
    );
    expect(payload).toMatchObject({
      mediaId: photo,
      variantName: 'content-640',
    });
  });

  it('hides a gated file’s id and name`,
  ],
]);
