/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/news-taxonomy.graphql.ts
 * 🎯 Purpose: Exposes News categories for the editor and the article's category and tags.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { UseGuards } from '@nestjs/common';
import {
  Field,
  ID,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { NewsCategoryVisibilityService } from '../../application/services/news-category-visibility.service';
import { NewsTaxonomyService } from '../../application/services/news-taxonomy.service';
import { NewsPostTypeModel } from './models/news-delivery.enums';
import {
  NewsAuthorModel,
  NewsCategorySummaryModel,
} from './models/news-delivery.model';
import { NewsEditorialArticleModel } from './models/news-editorial.model';

@ObjectType('NewsCategoryOption')
export class NewsCategoryOptionModel {
  @Field(() => ID) id!: string;
  @Field() name!: string;
  @Field() slug!: string;
  @Field(() => [NewsPostTypeModel]) allowedPostTypes!: NewsPostTypeModel[];
}

@Resolver(() => NewsEditorialArticleModel)
@UseGuards(JwtAuthGuard)
export class NewsTaxonomyResolver {
  constructor(
    private readonly taxonomy: NewsTaxonomyService,
    private readonly visibility: NewsCategoryVisibilityService,
  ) {}

  /** Lists the categories the actor may assign: hidden ones are not offered. */
  @Query(() => [NewsCategoryOptionModel])
  async newsCategories(
    @AuthUser() actor: AuthenticatedUser,
  ): Promise<NewsCategoryOptionModel[]> {
    const hidden = new Set(await this.visibility.hiddenCategoryIds(actor.id));
    const categories = (await this.taxonomy.listActiveCategories()).filter(
      ({ id }) => !hidden.has(id),
    );
    return categories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      allowedPostTypes: category.allowedPostTypes as NewsPostTypeModel[],
    }));
  }

  @ResolveField(() => ID, { nullable: true })
  async categoryId(
    @Parent() article: NewsEditorialArticleModel,
  ): Promise<string | null> {
    return (await this.taxonomy.articleTaxonomy(article.id)).categoryId;
  }

  @ResolveField(() => [String])
  async tagNames(
    @Parent() article: NewsEditorialArticleModel,
  ): Promise<string[]> {
    return (await this.taxonomy.articleTaxonomy(article.id)).tagNames;
  }

  @ResolveField(() => NewsAuthorModel)
  async author(
    @Parent() article: NewsEditorialArticleModel,
  ): Promise<NewsAuthorModel> {
    return (await this.taxonomy.articleSummary(article.id)).author;
  }

  @ResolveField(() => NewsCategorySummaryModel, { nullable: true })
  async primaryCategory(
    @Parent() article: NewsEditorialArticleModel,
  ): Promise<NewsCategorySummaryModel | null> {
    return (await this.taxonomy.articleSummary(article.id)).primaryCategory;
  }
}
