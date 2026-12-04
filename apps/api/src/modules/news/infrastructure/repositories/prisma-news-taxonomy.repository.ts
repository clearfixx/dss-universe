import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import {
  createEventEnvelope,
  type JsonValue,
  OutboxWriterService,
} from '@api/core/events';
import type {
  ArticleSummary,
  AudienceOptions,
  NewsTaxonomyRepository,
} from '../../domain/repositories/news-taxonomy.repository.interface';
import type {
  CreateNewsCategory,
  CreateNewsFieldDefinition,
  CreateNewsTag,
  ManagedNewsCategory,
  NewsCategory,
  NewsCategoryDraft,
  NewsFieldDefinition,
  NewsTag,
  UpdateNewsCategory,
} from '../../domain/types/news-taxonomy.type';
import type { NewsPostType } from '../../domain/types/news-article.type';

const PRODUCER = 'dss.api.news';

const CATEGORY_INCLUDE = {
  audience: { select: { subjectKey: true } },
} satisfies Prisma.NewsCategoryInclude;

type CategoryRow = Prisma.NewsCategoryGetPayload<{
  include: typeof CATEGORY_INCLUDE;
}>;

function toCategory({ audience, ...row }: CategoryRow): NewsCategory {
  return {
    ...row,
    audienceKeys: audience.map(({ subjectKey }) => subjectKey).sort(),
    allowedPostTypes: row.allowedPostTypes,
  };
}

/** Scalar write fields shared by create and update; audience is written apart. */
function categoryScalars(input: NewsCategoryDraft) {
  return {
    parentId: input.parentId,
    name: input.name,
    slug: input.slug,
    description: input.description,
    icon: input.icon,
    bannerMediaId: input.bannerMediaId,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
    accessMode: input.accessMode,
    allowedPostTypes: input.allowedPostTypes,
    allowComments: input.allowComments,
    allowRating: input.allowRating,
    allowIndexing: input.allowIndexing,
    searchable: input.searchable,
    seoTitle: input.seoTitle,
    seoDescription: input.seoDescription,
    seoKeywords: input.seoKeywords,
    ogTitle: input.ogTitle,
    ogDescription: input.ogDescription,
    ogImageMediaId: input.ogImageMediaId,
  };
}

@Injectable()
export class PrismaNewsTaxonomyRepository implements NewsTaxonomyRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
  ) {}

  async createCategory(input: CreateNewsCategory): Promise<NewsCategory> {
    return this.withConflict(async () =>
      this.prisma.$transaction(async (transaction) => {
        const category = await transaction.newsCategory.create({
          data: {
            ...categoryScalars(input),
            audience: {
              create: input.audienceKeys.map((subjectKey) => ({ subjectKey })),
            },
          },
          include: CATEGORY_INCLUDE,
        });
        await this.record(
          transaction,
          input.actorId,
          'category.created',
          'NewsCategory',
          category.id,
          { slug: category.slug, parentId: category.parentId },
        );
        return toCategory(category);
      }),
    );
  }

  async updateCategory(input: UpdateNewsCategory): Promise<NewsCategory> {
    return this.withConflict(async () =>
      this.prisma.$transaction(async (transaction) => {
        const category = await transaction.newsCategory.update({
          where: { id: input.id },
          data: {
            ...categoryScalars(input),
            audience: {
              deleteMany: {},
              create: input.audienceKeys.map((subjectKey) => ({ subjectKey })),
            },
          },
          include: CATEGORY_INCLUDE,
        });
        await this.record(
          transaction,
          input.actorId,
          'category.updated',
          'NewsCategory',
          category.id,
          { slug: category.slug, isActive: category.isActive },
        );
        return toCategory(category);
      }),
    );
  }

  async findCategory(id: string): Promise<NewsCategory | null> {
    const category = await this.prisma.newsCategory.findUnique({
      where: { id },
      include: CATEGORY_INCLUDE,
    });
    return category ? toCategory(category) : null;
  }

  async findCategoryBySlug(slug: string): Promise<NewsCategory | null> {
    const category = await this.prisma.newsCategory.findUnique({
      where: { slug },
      include: CATEGORY_INCLUDE,
    });
    return category ? toCategory(category) : null;
  }

  async categoryParent(
    id: string,
  ): Promise<{ parentId: string | null } | undefined> {
    const category = await this.prisma.newsCategory.findUnique({
      where: { id },
      select: { parentId: true },
    });
    return category ?? undefined;
  }

  async listAudienceOptions(): Promise<AudienceOptions> {
    const [roles, groups] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { name: 'asc' },
        select: { name: true, label: true },
      }),
      this.prisma.accessGroup.findMany({
        where: { enabled: true },
        orderBy: { key: 'asc' },
        select: { key: true, displayName: true },
      }),
    ]);
    return {
      // Same keys the access module emits for a viewer: role:<name>, group:<key>.
      roles: roles.map(({ name, label }) => ({ key: `role:${name}`, label })),
      groups: groups.map(({ key, displayName }) => ({
        key: `group:${key}`,
        label: displayName,
      })),
    };
  }

  async articleSummary(articleId: string): Promise<ArticleSummary> {
    const article = await this.prisma.newsArticle.findUniqueOrThrow({
      where: { id: articleId },
      select: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        categories: {
          where: { isPrimary: true },
          take: 1,
          select: {
            category: {
              select: { id: true, name: true, slug: true, icon: true },
            },
          },
        },
      },
    });
    return {
      author: article.author,
      primaryCategory: article.categories.at(0)?.category ?? null,
    };
  }

  async hasChildren(id: string): Promise<boolean> {
    return (
      (await this.prisma.newsCategory.count({ where: { parentId: id } })) > 0
    );
  }

  async listManagedCategories(): Promise<ManagedNewsCategory[]> {
    const [categories, links] = await Promise.all([
      this.prisma.newsCategory.findMany({
        include: CATEGORY_INCLUDE,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      // Published News only: drafts and archive never count.
      this.prisma.newsArticleCategory.findMany({
        where: { article: { status: 'PUBLISHED' } },
        select: { articleId: true, categoryId: true },
      }),
    ]);
    const own = new Map<string, Set<string>>();
    for (const { articleId, categoryId } of links) {
      const set = own.get(categoryId) ?? new Set<string>();
      set.add(articleId);
      own.set(categoryId, set);
    }
    return categories.map((category) => {
      const children = categories.filter(
        (candidate) => candidate.parentId === category.id,
      );
      // Parent: one shared counter over itself and its children (no double count).
      const shared = new Set<string>(own.get(category.id) ?? []);
      for (const child of children) {
        for (const articleId of own.get(child.id) ?? []) shared.add(articleId);
      }
      return {
        ...toCategory(category),
        articleCount:
          children.length > 0 ? shared.size : (own.get(category.id)?.size ?? 0),
        childCount: children.length,
      };
    });
  }

  async createTag(input: CreateNewsTag): Promise<NewsTag> {
    return this.withConflict(async () =>
      this.prisma.$transaction(async (transaction) => {
        const tag = await transaction.newsTag.create({
          data: { name: input.name, slug: input.slug },
        });
        await this.record(
          transaction,
          input.actorId,
          'tag.created',
          'NewsTag',
          tag.id,
          { slug: tag.slug },
        );
        return tag;
      }),
    );
  }

  async createFieldDefinition(
    input: CreateNewsFieldDefinition,
  ): Promise<NewsFieldDefinition> {
    return this.withConflict(async () =>
      this.prisma.$transaction(async (transaction) => {
        const definition = await transaction.newsFieldDefinition.create({
          data: {
            categoryId: input.categoryId,
            postType: input.postType,
            key: input.key,
            label: input.label,
            type: input.type,
            required: input.required,
            showInShort: input.showInShort,
            showInFull: input.showInFull,
            includeInSearch: input.includeInSearch,
            filterable: input.filterable,
            options:
              input.options === null
                ? Prisma.JsonNull
                : (input.options as Prisma.InputJsonValue),
            isActive: input.isActive,
          },
        });
        await this.record(
          transaction,
          input.actorId,
          'field.created',
          'NewsFieldDefinition',
          definition.id,
          {
            key: definition.key,
            type: definition.type,
            categoryId: definition.categoryId,
            postType: definition.postType,
          },
        );
        return definition;
      }),
    );
  }

  async listActiveCategories(): Promise<NewsCategory[]> {
    const rows = await this.prisma.newsCategory.findMany({
      where: { isActive: true },
      include: CATEGORY_INCLUDE,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toCategory);
  }

  async articleTaxonomy(
    articleId: string,
  ): Promise<{ categoryId: string | null; tagNames: string[] }> {
    const [category, tags] = await Promise.all([
      this.prisma.newsArticleCategory.findFirst({
        where: { articleId, isPrimary: true },
        orderBy: { position: 'asc' },
      }),
      this.prisma.newsArticleTag.findMany({
        where: { articleId },
        include: { tag: { select: { name: true } } },
        orderBy: { tagId: 'asc' },
      }),
    ]);
    return {
      categoryId: category?.categoryId ?? null,
      tagNames: tags.map((row) => row.tag.name),
    };
  }

  async categoryExists(id: string): Promise<boolean> {
    return (await this.prisma.newsCategory.count({ where: { id } })) === 1;
  }

  async scopeFieldKeyExists(
    categoryId: string | null,
    postType: NewsPostType | null,
    key: string,
  ): Promise<boolean> {
    return (
      (await this.prisma.newsFieldDefinition.count({
        where: {
          categoryId,
          postType,
          key,
        },
      })) > 0
    );
  }

  private async record(
    transaction: TransactionClient,
    actorId: string,
    action: string,
    targetType: string,
    targetId: string,
    payload: Record<string, JsonValue>,
  ): Promise<void> {
    await this.audit.append(transaction, {
      action: `news.${action}`,
      actorType: 'USER',
      actorId,
      targetType,
      targetId,
      metadata: payload,
    });
    await this.outbox.append(
      transaction,
      createEventEnvelope({
        name: `news.${action}.v1`,
        version: 1,
        category: 'domain',
        producer: PRODUCER,
        actorId,
        aggregate: { type: targetType, id: targetId },
        payload,
      }),
    );
  }

  private async withConflict<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('News taxonomy value already exists.');
      }
      throw error;
    }
  }
}
