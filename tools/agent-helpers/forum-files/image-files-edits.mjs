// One-off edit: images attached as files keep their original bytes and get a
// thumbnail. Run from the repository root.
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

edit(media + "application/services/media-upload-policy.service.ts", [
  [
    `      allowedMimeTypes: [
        'application/pdf',`,
    `      // An image attached as a file stays the author's own bytes, metadata
      // included, so its checksums match (owner 2026-11-29).
      allowedMimeTypes: [
        ...IMAGE_MIME_TYPES,
        'application/pdf',`,
  ],
  [
    `      allowedExtensions: ['pdf', 'zip', 'txt', 'md'],`,
    `      allowedExtensions: [...IMAGE_EXTENSIONS, 'pdf', 'zip', 'txt', 'md'],`,
  ],
]);

edit(media + "application/services/media-binary-upload.service.ts", [
  [
    `        ownerId,
        mediaId,
      );
      const job`,
    `        ownerId,
        mediaId,
        actualMimeType,
      );
      const job`,
  ],
  [
    `    ownerId: string,
    mediaId: string,
  ): MediaProcessingVariantSpec[] {
    const prefix = \`media/\${ownerId}/\${mediaId}/variants\`;`,
    `    ownerId: string,
    mediaId: string,
    mimeType: string,
  ): MediaProcessingVariantSpec[] {
    const prefix = \`media/\${ownerId}/\${mediaId}/variants\`;
    // The original stays untouched; only a separate thumbnail is generated.
    if (policyKey === 'attachment' && mimeType.startsWith('image/')) {
      return [
        {
          name: 'content-640',
          storageKey: \`\${prefix}/content-640.webp\`,
          width: 640,
          fit: 'inside',
        },
      ];
    }`,
  ],
]);

edit(media + "infrastructure/repositories/prisma-referenced-links.ts", [
  [
    `      const isImage = media.kind === 'IMAGE';`,
    `      // Covers both inline pictures and images attached as files.
      const isImage = media.mimeType.startsWith('image/');`,
  ],
]);

edit("apps/worker/src/local-media-file.processor.ts", [
  [
    `const MAX_INPUT_PIXELS = 40_000_000;`,
    `const MAX_INPUT_PIXELS = 40_000_000;
/** Attached photos are never re-encoded, so large camera files get a preview. */
const MAX_PREVIEW_INPUT_PIXELS = 100_000_000;`,
  ],
  [
    `      await copyFile(sourcePath, destinationPath);
      return {
        original: await this.describeFile(
          destinationPath,
          job.destinationKey,
          job.mimeType,
        ),
        variants: [],
      };`,
    `      await copyFile(sourcePath, destinationPath);
      // A preview is optional: a file that cannot be decoded stays a download.
      const previews = await Promise.allSettled(
        variantsToWrite.map(({ variant, destinationPath: variantPath }) =>
          this.writeVariant(
            sourcePath,
            variant,
            variantPath,
            MAX_PREVIEW_INPUT_PIXELS,
          ),
        ),
      );
      return {
        original: await this.describeFile(
          destinationPath,
          job.destinationKey,
          job.mimeType,
        ),
        variants: previews.flatMap((preview) =>
          preview.status === "fulfilled" ? [preview.value] : [],
        ),
      };`,
  ],
  [
    `    destinationPath: string,
  ): Promise<ProcessedMediaFile> {
    await mkdir(dirname(destinationPath), { recursive: true });
    const info = await this.openImage(sourcePath)`,
    `    destinationPath: string,
    maxInputPixels = MAX_INPUT_PIXELS,
  ): Promise<ProcessedMediaFile> {
    await mkdir(dirname(destinationPath), { recursive: true });
    const info = await this.openImage(sourcePath, maxInputPixels)`,
  ],
  [
    `  private openImage(path: string): Sharp {
    return sharp(path, {
      failOn: "warning",
      limitInputPixels: MAX_INPUT_PIXELS,`,
    `  private openImage(path: string, maxInputPixels = MAX_INPUT_PIXELS): Sharp {
    return sharp(path, {
      failOn: "warning",
      limitInputPixels: maxInputPixels,`,
  ],
]);

// A skipped preview must not shift the others onto the wrong storage key.
edit("apps/worker/src/s3-media-attempt.ts", [
  [
    `          for (const [index, file] of result.variants.entries()) {
            variants.push(await publish(file, job.variants[index]!.storageKey));
          }`,
    `          for (const file of result.variants) {
            const spec = job.variants.find(({ name }) => name === file.name)!;
            variants.push({
              ...(await publish(file, spec.storageKey)),
              name: file.name,
            });
          }`,
  ],
]);
