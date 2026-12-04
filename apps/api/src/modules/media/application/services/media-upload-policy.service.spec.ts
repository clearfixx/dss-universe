/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/application/services/media-upload-policy.service.spec.ts
 *
 * 🎯 Purpose:
 * Verifies Media v1 upload policy selection and declaration validation.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { MediaUploadPolicyException } from '../../domain/exceptions/media-upload-policy.exception';
import { MediaKind } from '../../domain/enums/media-kind.enum';
import { MediaUploadPolicyService } from './media-upload-policy.service';
import { MediaVisibility } from '../../domain/enums/media-visibility.enum';

describe('MediaUploadPolicyService', () => {
  const service = new MediaUploadPolicyService();

  it('normalizes and accepts a valid avatar declaration', () => {
    expect(
      service.validate({
        policyKey: 'avatar',
        originalFilename: 'Commander.JPEG',
        declaredMimeType: ' IMAGE/JPEG ',
        declaredSize: 1024,
      }),
    ).toMatchObject({
      extension: 'jpeg',
      normalizedMimeType: 'image/jpeg',
      policy: { key: 'avatar', kind: MediaKind.IMAGE },
    });
  });

  it('accepts an image attached as a file without turning it into a picture', () => {
    expect(
      service.validate({
        policyKey: 'attachment',
        originalFilename: 'photo.PNG',
        declaredMimeType: 'image/png',
        declaredSize: 6 * 1024 * 1024,
      }),
    ).toMatchObject({ policy: { kind: MediaKind.DOCUMENT } });
  });

  it.each([
    {
      name: 'zero-sized files',
      input: {
        policyKey: 'avatar' as const,
        originalFilename: 'avatar.png',
        declaredMimeType: 'image/png',
        declaredSize: 0,
      },
    },
    {
      name: 'oversized images',
      input: {
        policyKey: 'cover' as const,
        originalFilename: 'cover.webp',
        declaredMimeType: 'image/webp',
        declaredSize: 5 * 1024 * 1024 + 1,
      },
    },
    {
      name: 'disallowed MIME types',
      input: {
        policyKey: 'content-image' as const,
        originalFilename: 'payload.svg',
        declaredMimeType: 'image/svg+xml',
        declaredSize: 1024,
      },
    },
    {
      name: 'disallowed extensions',
      input: {
        policyKey: 'attachment' as const,
        originalFilename: 'archive.exe',
        declaredMimeType: 'application/zip',
        declaredSize: 1024,
      },
    },
  ])('rejects $name', ({ input }) => {
    expect(() => service.validate(input)).toThrow(MediaUploadPolicyException);
  });
});

describe('MediaUploadPolicyService news policies', () => {
  const service = new MediaUploadPolicyService();
  const MIB = 1024 * 1024;
  const declare = (
    policyKey: 'news-cover' | 'news-attachment',
    originalFilename: string,
    declaredMimeType: string,
    declaredSize = 1024,
  ) =>
    service.validate({
      policyKey,
      originalFilename,
      declaredMimeType,
      declaredSize,
    });

  it('gives a news cover a public image policy with a 5 MiB limit', () => {
    const cover = service.getPolicy('news-cover');
    expect(cover).toMatchObject({
      kind: MediaKind.IMAGE,
      visibility: MediaVisibility.PUBLIC,
      maximumBytes: 5 * MIB,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    });
    expect(declare('news-cover', 'cover.webp', 'image/webp').policy.key).toBe(
      'news-cover',
    );
  });

  it.each([
    ['animated GIF', 'cover.gif', 'image/gif'],
    ['SVG with script risk', 'cover.svg', 'image/svg+xml'],
    ['a PDF', 'cover.pdf', 'application/pdf'],
  ])('refuses %s as a news cover', (_name, filename, mime) => {
    expect(() => declare('news-cover', filename, mime)).toThrow(
      MediaUploadPolicyException,
    );
  });

  it('refuses a news cover above 5 MiB and an empty declaration', () => {
    expect(() =>
      declare('news-cover', 'cover.jpg', 'image/jpeg', 5 * MIB + 1),
    ).toThrow(MediaUploadPolicyException);
    expect(() => declare('news-cover', 'cover.jpg', 'image/jpeg', 0)).toThrow(
      MediaUploadPolicyException,
    );
  });

  it('gives a news attachment a public document policy with a 25 MiB limit', () => {
    expect(service.getPolicy('news-attachment')).toMatchObject({
      kind: MediaKind.DOCUMENT,
      visibility: MediaVisibility.PUBLIC,
      maximumBytes: 25 * MIB,
    });
    for (const [filename, mime] of [
      ['guide.pdf', 'application/pdf'],
      ['sources.zip', 'application/zip'],
      ['notes.txt', 'text/plain'],
      ['notes.md', 'text/markdown'],
      ['photo.png', 'image/png'],
    ]) {
      expect(
        declare('news-attachment', filename, mime, 25 * MIB).policy.key,
      ).toBe('news-attachment');
    }
  });

  it.each([
    ['an executable', 'setup.exe', 'application/x-msdownload'],
    ['a script', 'run.sh', 'application/x-sh'],
    ['an unlisted type', 'data.csv', 'text/csv'],
  ])('refuses %s as a news attachment', (_name, filename, mime) => {
    expect(() => declare('news-attachment', filename, mime)).toThrow(
      MediaUploadPolicyException,
    );
  });

  it('refuses a news attachment above 25 MiB', () => {
    expect(() =>
      declare('news-attachment', 'guide.pdf', 'application/pdf', 25 * MIB + 1),
    ).toThrow(MediaUploadPolicyException);
  });

  it('keeps a cover and an attachment apart: cover is image-only and smaller', () => {
    expect(service.getPolicy('news-cover').kind).toBe(MediaKind.IMAGE);
    expect(service.getPolicy('news-attachment').kind).toBe(MediaKind.DOCUMENT);
    expect(() => declare('news-cover', 'guide.pdf', 'application/pdf')).toThrow(
      MediaUploadPolicyException,
    );
    expect(() =>
      declare('news-attachment', 'cover.jpg', 'image/jpeg', 6 * MIB),
    ).not.toThrow();
  });
});
