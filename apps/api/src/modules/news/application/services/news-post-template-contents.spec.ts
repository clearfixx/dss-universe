import { BadRequestException } from '@nestjs/common';

import { NewsPostTemplateService } from './news-post-template.service';

describe('News contents list in the template', () => {
  const service = new NewsPostTemplateService();

  it('keeps manual entries for every post type', () => {
    expect(
      service.normalize('STANDARD', {
        toc: [{ title: ' Вступ ', target: 'Вступ до теми' }],
      }),
    ).toEqual({ toc: [{ title: 'Вступ', target: 'Вступ до теми' }] });
  });

  it('omits the list when it is empty', () => {
    expect(service.normalize('TEXT', { toc: [] })).toEqual({});
  });

  it('rejects entries without a title or heading', () => {
    expect(() =>
      service.normalize('STANDARD', { toc: [{ title: '', target: 'x' }] }),
    ).toThrow(BadRequestException);
  });

  it('rejects more entries than the limit', () => {
    const toc = Array.from({ length: 31 }, (_, i) => ({
      title: `t${i}`,
      target: `h${i}`,
    }));
    expect(() => service.normalize('STANDARD', { toc })).toThrow(
      BadRequestException,
    );
  });
});
