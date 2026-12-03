import { NewsPostTemplateService } from './news-post-template.service';

describe('NewsPostTemplateService source credit', () => {
  const service = new NewsPostTemplateService();

  it('keeps the source for every post type', () => {
    expect(service.normalize('STANDARD', { source: '  Agency X  ' })).toEqual({
      source: 'Agency X',
    });
    expect(
      service.normalize('GALLERY', { source: 'Agency X', imageMediaIds: [] }),
    ).toEqual({ imageMediaIds: [], source: 'Agency X' });
  });

  it('drops an empty source and bounds long ones', () => {
    expect(service.normalize('TEXT', { source: '   ' })).toEqual({});
    const long = 'a'.repeat(500);
    expect(service.normalize('STANDARD', { source: long })).toEqual({
      source: 'a'.repeat(200),
    });
  });
});
