/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/news-category-admin.graphql.ts
 * 🎯 Purpose: Command Deck operations for News categories (tree, counters, create, edit).
 * ⚠️ Important: Requires news.taxonomy.manage; validation and hierarchy rules live in NewsTaxonomyService.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import { NewsTaxonomyService } from '../../application/services/news-taxonomy.service';
import { NewsAdminRoleGuard } from './guards/news-admin-role.guard';
import type {
  ManagedNewsCategory,
  NewsCategoryDraft,
} from '../../domain/types/news-taxonomy.type';
import { NewsCategoryInput } from './inputs/news-category.input';
import {
  ManagedNewsCategoryModel,
  NewsAudienceOptionsModel,
  NewsCategoryAccessModeModel,
} from './models/news-category-admin.model';

function toModel(category: ManagedNewsCategory): ManagedNewsCategoryModel {
  return {
    id: category.id,
    parentId: category.parentId,
    name: category.name,
    slug: category.slug,
    description: category.description,
    icon: category.icon,
    bannerMediaId: category.bannerMediaId,
    sortOrder: category.sortOrder,
    accessMode: category.accessMode as NewsCategoryAccessModeModel,
    audienceKeys: category.audienceKeys,
    allowedPostTypes:
      category.allowedPostTypes as ManagedNewsCategoryModel['allowedPostTypes'],
    switches: {
      active: category.isActive,
      allowComments: category.allowComments,
      searchable: category.searchable,
      allowIndexing: category.allowIndexing,
      allowRating: category.allowRating,
    },
    seo: {
      title: category.seoTitle,
      description: category.seoDescription,
      keywords: category.seoKeywords,
      ogTitle: category.ogTitle,
      ogDescription: category.ogDescription,
      ogImageMediaId: category.ogImageMediaId,
    },
    articleCount: category.articleCount,
    childCount: category.childCount,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
}

function toDraft(input: NewsCategoryInput): NewsCategoryDraft {
  return {
    parentId: input.parentId ?? null,
    name: input.name,
    slug: input.slug,
    description: input.description ?? null,
    icon: input.icon ?? null,
    bannerMediaId: input.bannerMediaId ?? null,
    sortOrder: input.sortOrder,
    isActive: input.switches.active,
    accessMode: input.accessMode,
    audienceKeys: input.audienceKeys,
    allowedPostTypes: input.allowedPostTypes,
    allowComments: input.switches.allowComments,
    allowRating: input.switches.allowRating,
    allowIndexing: input.switches.allowIndexing,
    searchable: input.switches.searchable,
    seoTitle: input.seo.title ?? null,
    seoDescription: input.seo.description ?? null,
    seoKeywords: input.seo.keywords ?? null,
    ogTitle: input.seo.ogTitle ?? null,
    ogDescription: input.seo.ogDescription ?? null,
    ogImageMediaId: input.seo.ogImageMediaId ?? null,
  };
}

@Resolver()
@UseGuards(JwtAuthGuard, PermissionsGuard, NewsAdminRoleGuard)
@RequirePermissions(Permission.NewsTaxonomyManage)
export class NewsCategoryAdminResolver {
  constructor(private readonly taxonomy: NewsTaxonomyService) {}

  @Query(() => [ManagedNewsCategoryModel])
  async managedNewsCategories(): Promise<ManagedNewsCategoryModel[]> {
    return (await this.taxonomy.listManagedCategories()).map(toModel);
  }

  /** Roles and enabled access groups a category can be restricted to. */
  @Query(() => NewsAudienceOptionsModel)
  newsCategoryAudienceOptions(): Promise<NewsAudienceOptionsModel> {
    return this.taxonomy.listAudienceOptions();
  }

  @RequireAdminOperation()
  @Mutation(() => ManagedNewsCategoryModel)
  async createNewsCategory(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: NewsCategoryInput,
  ): Promise<ManagedNewsCategoryModel> {
    const created = await this.taxonomy.createCategory({
      ...toDraft(input),
      actorId: actor.id,
    });
    return this.reload(created.id);
  }

  @RequireAdminOperation()
  @Mutation(() => ManagedNewsCategoryModel)
  async updateNewsCategory(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: NewsCategoryInput,
  ): Promise<ManagedNewsCategoryModel> {
    const updated = await this.taxonomy.updateCategory({
      ...toDraft(input),
      id,
      actorId: actor.id,
    });
    return this.reload(updated.id);
  }

  /** Re-reads the managed projection so counters are current in the response. */
  private async reload(id: string): Promise<ManagedNewsCategoryModel> {
    const row = (await this.taxonomy.listManagedCategories()).find(
      (category) => category.id === id,
    );
    if (!row) throw new Error('News category disappeared after save.');
    return toModel(row);
  }
}
