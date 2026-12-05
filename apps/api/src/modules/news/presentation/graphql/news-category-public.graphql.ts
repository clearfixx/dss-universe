/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/news-category-public.graphql.ts
 * 🎯 Purpose: Public News category metadata (icon, SEO) for the head of public pages.
 * ⚠️ Important: Returns null unless the category is public and switched on, so hidden or
 *    restricted categories never leak their SEO text to guests.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Args, Query, Resolver } from '@nestjs/graphql';
import { NewsTaxonomyService } from '../../application/services/news-taxonomy.service';
import { NewsCategoryPublicMetaModel } from './models/news-category-admin.model';

@Resolver()
export class NewsCategoryPublicResolver {
  constructor(private readonly taxonomy: NewsTaxonomyService) {}

  @Query(() => NewsCategoryPublicMetaModel, { nullable: true })
  newsCategoryMeta(
    @Args('slug') slug: string,
  ): Promise<NewsCategoryPublicMetaModel | null> {
    return this.taxonomy.publicCategoryMeta(slug);
  }
}
