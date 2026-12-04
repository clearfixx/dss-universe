import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  NEWS_TAXONOMY_REPOSITORY,
  type NewsTaxonomyRepository,
} from '../../domain/repositories/news-taxonomy.repository.interface';
import { NEWS_CATEGORY_AUDIENCE_KEY_PATTERN } from '../../domain/rules/news-category.rules';
import { NewsCategoryVisibilityService } from './news-category-visibility.service';
import type {
  CreateNewsCategory,
  CreateNewsFieldDefinition,
  CreateNewsTag,
  NewsCategoryDraft,
  UpdateNewsCategory,
} from '../../domain/types/news-taxonomy.type';
import { NEWS_CATEGORY_ACCESS_MODES } from '../../domain/types/news-taxonomy.type';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

/** A Lucide icon name in kebab-case, e.g. 'newspaper' or 'file-text'. */
const ICON_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizeIconName(name: string | null): string | null {
  if (name !== null && !ICON_NAME_PATTERN.test(name)) {
    throw new BadRequestException(
      'Icon must be a Lucide icon name in kebab-case.',
    );
  }
  return name;
}

function trimmedOrNull(
  value: string | null | undefined,
  max: number,
  label: string,
): string | null {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length > max) {
    throw new BadRequestException(
      `${label} must be at most ${max} characters.`,
    );
  }
  return trimmed || null;
}

@Injectable()
export class NewsTaxonomyService {
  constructor(
    @Inject(NEWS_TAXONOMY_REPOSITORY)
    private readonly taxonomy: NewsTaxonomyRepository,
    private readonly visibility: NewsCategoryVisibilityService,
  ) {}

  async createCategory(input: CreateNewsCategory) {
    const draft = await this.normalizeCategoryDraft(input, null);
    return this.taxonomy.createCategory({ ...draft, actorId: input.actorId });
  }

  async updateCategory(input: UpdateNewsCategory) {
    const current = await this.taxonomy.findCategory(input.id);
    if (!current) throw new NotFoundException('News category was not found.');
    const draft = await this.normalizeCategoryDraft(input, input.id);
    return this.taxonomy.updateCategory({
      ...draft,
      id: input.id,
      actorId: input.actorId,
    });
  }

  /**
   * Head metadata for guests. A category a guest cannot see gives null, so its
   * name and SEO text never reach a public page.
   */
  async publicCategoryMeta(slug: string) {
    const category = await this.taxonomy.findCategoryBySlug(
      slug.trim().toLowerCase(),
    );
    if (
      !category ||
      (await this.visibility.hiddenCategoryIds()).includes(category.id)
    ) {
      return null;
    }
    return {
      name: category.name,
      slug: category.slug,
      icon: category.icon,
      allowIndexing: category.allowIndexing,
      seo: {
        title: category.seoTitle,
        description: category.seoDescription,
        keywords: category.seoKeywords,
        ogTitle: category.ogTitle,
        ogDescription: category.ogDescription,
        ogImageMediaId: category.ogImageMediaId,
      },
    };
  }

  articleSummary(articleId: string) {
    return this.taxonomy.articleSummary(articleId);
  }

  listAudienceOptions() {
    return this.taxonomy.listAudienceOptions();
  }

  listManagedCategories() {
    return this.taxonomy.listManagedCategories();
  }

  findCategory(id: string) {
    return this.taxonomy.findCategory(id);
  }

  /**
   * Validates and trims a category draft. Two levels only: a parent has no
   * parent of its own, and a category with children cannot become a child.
   */
  private async normalizeCategoryDraft(
    input: NewsCategoryDraft,
    selfId: string | null,
  ): Promise<NewsCategoryDraft> {
    const name = input.name.trim();
    const slug = input.slug.trim().toLowerCase();
    this.assertNameAndSlug(name, slug);
    if (input.allowedPostTypes.length === 0) {
      throw new BadRequestException(
        'A News category must allow at least one post type.',
      );
    }
    if (!NEWS_CATEGORY_ACCESS_MODES.includes(input.accessMode)) {
      throw new BadRequestException('Unknown News category access mode.');
    }
    const audienceKeys = [
      ...new Set(input.audienceKeys.map((key) => key.trim().toLowerCase())),
    ].sort();
    for (const key of audienceKeys) {
      if (!NEWS_CATEGORY_AUDIENCE_KEY_PATTERN.test(key)) {
        throw new BadRequestException(
          `Audience entry "${key}" must look like role:<name> or group:<key>.`,
        );
      }
    }
    if (input.accessMode === 'RESTRICTED' && audienceKeys.length === 0) {
      throw new BadRequestException(
        'A restricted News category needs at least one user group.',
      );
    }
    if (input.accessMode === 'PUBLIC' && audienceKeys.length > 0) {
      throw new BadRequestException(
        'User groups apply only to restricted News categories.',
      );
    }
    if (input.sortOrder < 0 || !Number.isInteger(input.sortOrder)) {
      throw new BadRequestException(
        'Sort order must be a non-negative integer.',
      );
    }
    const parentId = input.parentId?.trim() || null;
    if (parentId) {
      if (parentId === selfId) {
        throw new BadRequestException(
          'A News category cannot be its own parent.',
        );
      }
      const parent = await this.taxonomy.categoryParent(parentId);
      if (!parent) {
        throw new NotFoundException('Parent News category was not found.');
      }
      if (parent.parentId) {
        throw new BadRequestException(
          'News categories support two levels: the parent is already a subcategory.',
        );
      }
      if (selfId && (await this.taxonomy.hasChildren(selfId))) {
        throw new BadRequestException(
          'A category with subcategories cannot become a subcategory.',
        );
      }
    }
    return {
      parentId,
      name,
      slug,
      description: trimmedOrNull(input.description, 500, 'Description'),
      icon: normalizeIconName(trimmedOrNull(input.icon, 40, 'Icon')),
      bannerMediaId: trimmedOrNull(input.bannerMediaId, 64, 'Banner'),
      sortOrder: input.sortOrder,
      isActive: input.isActive,
      accessMode: input.accessMode,
      audienceKeys,
      allowedPostTypes: input.allowedPostTypes,
      allowComments: input.allowComments,
      allowRating: input.allowRating,
      allowIndexing: input.allowIndexing,
      searchable: input.searchable,
      seoTitle: trimmedOrNull(input.seoTitle, 70, 'SEO title'),
      seoDescription: trimmedOrNull(
        input.seoDescription,
        180,
        'SEO description',
      ),
      seoKeywords: trimmedOrNull(input.seoKeywords, 255, 'SEO keywords'),
      ogTitle: trimmedOrNull(input.ogTitle, 95, 'OG title'),
      ogDescription: trimmedOrNull(input.ogDescription, 200, 'OG description'),
      ogImageMediaId: trimmedOrNull(input.ogImageMediaId, 64, 'OG image'),
    };
  }

  listActiveCategories() {
    return this.taxonomy.listActiveCategories();
  }

  articleTaxonomy(articleId: string) {
    return this.taxonomy.articleTaxonomy(articleId);
  }

  createTag(input: CreateNewsTag) {
    const normalized = {
      ...input,
      name: input.name.trim(),
      slug: input.slug.trim().toLowerCase(),
    };
    this.assertNameAndSlug(normalized.name, normalized.slug);
    return this.taxonomy.createTag(normalized);
  }

  async createFieldDefinition(input: CreateNewsFieldDefinition) {
    const normalized = {
      ...input,
      key: input.key.trim().toLowerCase(),
      label: input.label.trim(),
    };
    if (!FIELD_KEY_PATTERN.test(normalized.key)) {
      throw new BadRequestException('News field key has an invalid format.');
    }
    if (normalized.label.length < 2 || normalized.label.length > 80) {
      throw new BadRequestException(
        'News field label must be 2–80 characters.',
      );
    }
    if (
      normalized.categoryId &&
      !(await this.taxonomy.categoryExists(normalized.categoryId))
    ) {
      throw new NotFoundException('News field category was not found.');
    }
    if (
      (normalized.type === 'SELECT' || normalized.type === 'MULTI_SELECT') &&
      (!Array.isArray(normalized.options) ||
        normalized.options.length === 0 ||
        normalized.options.some(
          (option) => typeof option !== 'string' || option.trim().length === 0,
        ))
    ) {
      throw new BadRequestException(
        'Select News fields require non-empty string options.',
      );
    }
    if (
      await this.taxonomy.scopeFieldKeyExists(
        normalized.categoryId,
        normalized.postType,
        normalized.key,
      )
    ) {
      throw new ConflictException(
        'A News field with this key already exists in the same scope.',
      );
    }
    return this.taxonomy.createFieldDefinition(normalized);
  }

  private assertNameAndSlug(name: string, slug: string): void {
    if (name.length < 2 || name.length > 80) {
      throw new BadRequestException('Name must be 2–80 characters.');
    }
    if (!SLUG_PATTERN.test(slug)) {
      throw new BadRequestException('Slug has an invalid format.');
    }
  }
}
