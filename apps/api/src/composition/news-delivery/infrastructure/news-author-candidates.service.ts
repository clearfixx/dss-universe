/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition
 * 📄 File: apps/api/src/composition/news-delivery/infrastructure/news-author-candidates.service.ts
 *
 * 🎯 Purpose:
 * Bounded reads for the News author picker: candidate search and named authors,
 * over the Users owner's public projection, in one read transaction.
 *
 * ⚠️ Important:
 * Authorization is applied by the resolver (JWT and news.publish). This service
 * validates the input bounds and never returns more than the minimal projection.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import { PrismaPublicProfileReader } from '@api/modules/users/infrastructure';

export const AUTHOR_TERM_MAX = 64;
export const AUTHOR_PAGE_SIZE_MAX = 25;
export const AUTHOR_IDS_MAX = 50;

@Injectable()
export class NewsAuthorCandidatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: PrismaPublicProfileReader,
  ) {}

  async search(input: { term: string | null; page: number; pageSize: number }) {
    const term = (input.term ?? '').trim();
    if (term.length > AUTHOR_TERM_MAX)
      throw new BadRequestException('Author search term is too long.');
    if (!Number.isInteger(input.page) || input.page < 1)
      throw new BadRequestException('Author search page is invalid.');
    if (
      !Number.isInteger(input.pageSize) ||
      input.pageSize < 1 ||
      input.pageSize > AUTHOR_PAGE_SIZE_MAX
    )
      throw new BadRequestException('Author search page size is invalid.');
    const { items, total } = await this.prisma.$transaction((transaction) =>
      this.profiles.searchActiveHandles(transaction, {
        term,
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
    );
    return {
      items,
      total,
      page: input.page,
      pageSize: input.pageSize,
      totalPages: Math.ceil(total / input.pageSize),
    };
  }

  async byIds(ids: readonly string[]) {
    const unique = [...new Set(ids)];
    if (unique.length > AUTHOR_IDS_MAX)
      throw new BadRequestException('Too many authors requested.');
    return this.prisma.$transaction((transaction) =>
      this.profiles.handlesByIds(transaction, unique),
    );
  }
}
