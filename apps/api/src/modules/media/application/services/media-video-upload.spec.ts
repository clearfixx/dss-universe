import { MediaMimeInspectionService } from './media-mime-inspection.service';
import { MediaUploadPolicyService } from './media-upload-policy.service';

describe('News video upload', () => {
  const inspection = new MediaMimeInspectionService();

  it('recognises MP4 and WebM content by signature', () => {
    const mp4 = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from('ftypisom'),
      Buffer.alloc(16),
    ]);
    const webm = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.alloc(16),
    ]);
    expect(inspection.inspect(mp4, 'video/mp4')).toBe('video/mp4');
    expect(inspection.inspect(webm, 'video/webm')).toBe('video/webm');
  });

  it('keeps the video policy to MP4 and WebM originals', () => {
    const policy = new MediaUploadPolicyService().getPolicy('content-video');
    expect(policy.allowedMimeTypes).toEqual(['video/mp4', 'video/webm']);
    expect(policy.allowedExtensions).toEqual(['mp4', 'webm']);
    expect(policy.kind).toBe('VIDEO');
  });
});
