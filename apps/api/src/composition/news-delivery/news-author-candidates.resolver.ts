/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition
 * 📄 File: apps/api/src/composition/news-delivery/news-author-candidates.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL transport of the News author picker: bounded candidate search and the
 * named authors of listed articles.
 *
 * ⚠️ Important:
 * Requires a signed-in user holding news.publish (the same right that changes an
 * author). The author change itself keeps its administrative role check in News.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Query, Resolver } from '@nestjs/graphql';
import { JwtAuthGuard } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import {
  NewsAuthorCandidateModel,
  NewsAuthorCandidatePageModel,
} from './news-author-candidates.model';
import { NewsAuthorCandidatesService } from './infrastructure/news-author-candidates.service';

@Resolver()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NewsAuthorCandidatesResolver {
  constructor(private readonly candidates: NewsAuthorCandidatesService) {}

  @Query(() => NewsAuthorCandidatePageModel)
  @RequirePermissions(Permission.NewsPublish)
  newsAuthorCandidates(
    @Args('term', { type: () => String, nullable: true }) term: string | null,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('pageSize', { type: () => Int, defaultValue: 10 }) pageSize: number,
  ): Promise<NewsAuthorCandidatePageModel> {
    return this.candidates.search({ term, page, pageSize });
  }

  @Query(() => [NewsAuthorCandidateModel])
  @RequirePermissions(Permission.NewsPublish)
  newsAuthorsByIds(
    @Args('ids', { type: () => [ID] }) ids: string[],
  ): Promise<readonly NewsAuthorCandidateModel[]> {
    return this.candidates.byIds(ids);
  }
}
