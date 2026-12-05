import { BadRequestException } from '@nestjs/common';
import { NewsAuthorCandidatesService } from './news-author-candidates.service';

type SearchInput = { term: string; skip: number; take: number };

function harness(total = 0) {
  const prisma = {
    $transaction: jest.fn((work: (tx: unknown) => unknown) => work({})),
  };
  const searchActiveHandles = jest
    .fn<Promise<{ items: unknown[]; total: number }>, [unknown, SearchInput]>()
    .mockResolvedValue({ items: [], total });
  const handlesByIds = jest
    .fn<Promise<unknown[]>, [unknown, readonly string[]]>()
    .mockResolvedValue([]);
  const profiles = { searchActiveHandles, handlesByIds };
  const service = new NewsAuthorCandidatesService(
    prisma as never,
    profiles as never,
  );
  return { service, searchActiveHandles, handlesByIds };
}

describe('NewsAuthorCandidatesService', () => {
  it('computes the page offset and the total pages for a bounded search', async () => {
    const h = harness(23);
    const page = await h.service.search({
      term: ' ana ',
      page: 3,
      pageSize: 10,
    });
    expect(page).toMatchObject({
      page: 3,
      pageSize: 10,
      total: 23,
      totalPages: 3,
    });
    expect(h.searchActiveHandles).toHaveBeenCalledWith(expect.anything(), {
      term: 'ana',
      skip: 20,
      take: 10,
    });
  });

  it('returns an empty page without an error when the page is past the end', async () => {
    const h = harness(5);
    const page = await h.service.search({ term: null, page: 9, pageSize: 10 });
    expect(page.items).toEqual([]);
    expect(page.totalPages).toBe(1);
  });

  it.each([
    [
      { term: 'x'.repeat(65), page: 1, pageSize: 10 },
      'Author search term is too long.',
    ],
    [{ term: null, page: 0, pageSize: 10 }, 'Author search page is invalid.'],
    [{ term: null, page: 1.5, pageSize: 10 }, 'Author search page is invalid.'],
    [
      { term: null, page: 1, pageSize: 0 },
      'Author search page size is invalid.',
    ],
    [
      { term: null, page: 1, pageSize: 26 },
      'Author search page size is invalid.',
    ],
  ])('rejects out-of-bounds search input %#', async (input, message) => {
    const h = harness();
    await expect(h.service.search(input)).rejects.toThrow(message);
    expect(h.searchActiveHandles).not.toHaveBeenCalled();
  });

  it('caps the named-author lookup and removes duplicate ids', async () => {
    const h = harness();
    await h.service.byIds(['a', 'a', 'b']);
    expect(h.handlesByIds).toHaveBeenCalledWith(expect.anything(), ['a', 'b']);
    const many = Array.from({ length: 51 }, (_, i) => `id-${i}`);
    await expect(h.service.byIds(many)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
