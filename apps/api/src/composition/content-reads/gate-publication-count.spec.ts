/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Content Read Integration
 * 📄 File: apps/api/src/composition/content-reads/gate-publication-count.spec.ts
 *
 * 🎯 Purpose:
 * Pins what the PUBLICATIONS gate counts: public published News plus public
 * Research Lab pages by their creator, with no defaults on failure.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { PrismaService } from '@api/core/database';
import { PrismaNewsPublicationCount } from '../../modules/news/infrastructure/prisma-news-publication-count';
import { PrismaResearchPublicationCount } from '../../modules/research-lab/infrastructure/prisma-research-publication-count';
import { GatePublicationCountAdapter } from './infrastructure/gate-publication-count.adapter';

describe('PUBLICATIONS gate count', () => {
  const articles = jest.fn().mockResolvedValue(2);
  const pages = jest.fn().mockResolvedValue(3);
  const prisma = {
    newsArticle: { count: articles },
    researchPage: { count: pages },
  } as unknown as PrismaService;
  const adapter = new GatePublicationCountAdapter(
    new PrismaNewsPublicationCount(prisma),
    new PrismaResearchPublicationCount(prisma),
  );

  it('adds up what anyone can read now', async () => {
    await expect(adapter.countByAuthor('author')).resolves.toBe(5);
    expect(articles).toHaveBeenCalledWith({
      where: {
        authorId: 'author',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publishedAt: { lte: expect.any(Date) as Date },
      },
    });
    expect(pages).toHaveBeenCalledWith({
      where: {
        creatorId: 'author',
        state: 'ACTIVE',
        visibility: 'PUBLIC',
        publishedRevisionId: { not: null },
      },
    });
  });

  it('fails closed when one owner cannot answer', async () => {
    pages.mockRejectedValueOnce(new Error('Unavailable'));
    await expect(adapter.countByAuthor('author')).rejects.toThrow(
      'Unavailable',
    );
  });
});
