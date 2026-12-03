import type {
  CreateNewsCategory,
  CreateNewsFieldDefinition,
  CreateNewsTag,
  ManagedNewsCategory,
  NewsCategory,
  NewsFieldDefinition,
  NewsTag,
  UpdateNewsCategory,
} from '../types/news-taxonomy.type';
import type { NewsPostType } from '../types/news-article.type';

export type ArticleSummary = {
  author: {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
  };
  primaryCategory: {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
  } | null;
};

export type AudienceOptions = {
  roles: Array<{ key: string; label: string }>;
  groups: Array<{ key: string; label: string }>;
};

export const NEWS_TAXONOMY_REPOSITORY = Symbol('NEWS_TAXONOMY_REPOSITORY');

export interface NewsTaxonomyRepository {
  createCategory(input: CreateNewsCategory): Promise<NewsCategory>;
  updateCategory(input: UpdateNewsCategory): Promise<NewsCategory>;
  createTag(input: CreateNewsTag): Promise<NewsTag>;
  createFieldDefinition(
    input: CreateNewsFieldDefinition,
  ): Promise<NewsFieldDefinition>;
  categoryExists(id: string): Promise<boolean>;
  findCategory(id: string): Promise<NewsCategory | null>;
  findCategoryBySlug(slug: string): Promise<NewsCategory | null>;
  listActiveCategories(): Promise<NewsCategory[]>;
  /** Every category, with the News counter (shared for parents). */
  listManagedCategories(): Promise<ManagedNewsCategory[]>;
  /** Parent id of a category, or undefined when the category does not exist. */
  categoryParent(id: string): Promise<{ parentId: string | null } | undefined>;
  hasChildren(id: string): Promise<boolean>;
  /** Author and primary category of one article, for the Command Deck list. */
  articleSummary(articleId: string): Promise<ArticleSummary>;
  /** Roles and enabled access groups a category can be restricted to. */
  listAudienceOptions(): Promise<AudienceOptions>;
  articleTaxonomy(articleId: string): Promise<{
    categoryId: string | null;
    tagNames: string[];
  }>;
  scopeFieldKeyExists(
    categoryId: string | null,
    postType: NewsPostType | null,
    key: string,
  ): Promise<boolean>;
}
