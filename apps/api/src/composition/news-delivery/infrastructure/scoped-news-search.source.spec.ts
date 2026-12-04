/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition Tests
 * 📄 File: apps/api/src/composition/news-delivery/infrastructure/scoped-news-search.source.spec.ts
 *
 * 🎯 Purpose:
 * Pins that the global shared search resolves the category scope inside its
 * own snapshot, for the same viewer, before any item or facet is computed.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Prisma } from '@prisma/client';
import { ScopedNewsSearchSource } from './scoped-news-search.source';

describe('ScopedNewsSearchSource', () => {
  it('resolves the viewer scope inside the search snapshot', async () => {
    const tx = {} as Prisma.TransactionClient;
    const search = {
      searchArticles: jest.fn(
        async (
          _query: unknown,
          hidden: (t: Prisma.TransactionClient) => Promise<readonly string[]>,
        ) => ({
          items: [],
          total: 0,
          categories: [],
          hidden: await hidden(tx),
        }),
      ),
    };
    const scope = {
      hiddenCategoryIds: jest.fn().mockResolvedValue(['staff']),
    };
    const source = new ScopedNewsSearchSource(search as never, scope as never);
    const query = { term: 'alpha', page: 1, pageSize: 10, viewerId: 'viewer' };

    await expect(source.searchArticles(query)).resolves.toMatchObject({
      hidden: ['staff'],
    });
    expect(scope.hiddenCategoryIds).toHaveBeenCalledWith(tx, 'viewer');
  });

  it('fails closed when the scope cannot be resolved', async () => {
    const search = {
      searchArticles: jest.fn(
        async (
          _query: unknown,
          hidden: (t: Prisma.TransactionClient) => Promise<readonly string[]>,
        ) => hidden({} as Prisma.TransactionClient),
      ),
    };
    const scope = {
      hiddenCategoryIds: jest.fn().mockRejectedValue(new Error('scope down')),
    };
    const source = new ScopedNewsSearchSource(search as never, scope as never);
    await expect(
      source.searchArticles({ term: 'alpha', page: 1, pageSize: 10 }),
    ).rejects.toThrow('scope down');
  });
});
