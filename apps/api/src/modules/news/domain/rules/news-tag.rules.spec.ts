import { BadRequestException } from '@nestjs/common';

import {
  NEWS_TAG_LIMIT,
  newsTagSlug,
  normalizeNewsTagNames,
} from './news-tag.rules';

describe('News tag rules', () => {
  it('trims, merges case-insensitive duplicates and drops blanks', () => {
    expect(
      normalizeNewsTagNames([' Політика ', '', 'політика', '  Економіка  ']),
    ).toEqual(['Політика', 'Економіка']);
  });

  it('keeps Ukrainian letters in the tag slug', () => {
    expect(newsTagSlug('Нова Економіка!')).toBe('нова-економіка');
  });

  it('rejects more tags than the limit', () => {
    const tags = Array.from(
      { length: NEWS_TAG_LIMIT + 1 },
      (_, index) => `t${index}`,
    );
    expect(() => normalizeNewsTagNames(tags)).toThrow(BadRequestException);
  });

  it('rejects tags without letters or digits', () => {
    expect(() => normalizeNewsTagNames(['!!!'])).toThrow(BadRequestException);
  });
});
