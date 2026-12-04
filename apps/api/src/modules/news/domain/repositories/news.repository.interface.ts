import type { NewsCategoryVisibilityInput } from '../rules/news-category.rules';
import type {
  CreateNewsDraft,
  NewsArticle,
  NewsEditorialListPage,
  NewsCalendarQuery,
  NewsEditorialListQuery,
  SaveNewsDraft,
} from '../types/news-article.type';

export type NewsCategoryAssignmentFact = NewsCategoryVisibilityInput &
  Readonly<{ allowedPostTypes: readonly string[] }>;

export const NEWS_REPOSITORY = Symbol('NEWS_REPOSITORY');

export interface NewsRepository {
  createDraft(input: CreateNewsDraft): Promise<NewsArticle>;
  findById(id: string): Promise<NewsArticle | null>;
  /**
   * Category switches and ids that apply to the article: a capability is off when any of its
   * categories turns it off.
   */
  categoryGates(articleId: string): Promise<{
    allowComments: boolean;
    allowRating: boolean;
    categoryIds: string[];
  }>;
  /** Every category with the facts needed to decide whether a viewer may see or assign it. */
  categoryVisibilityFacts(): Promise<NewsCategoryAssignmentFact[]>;
  findBySlug(language: string, slug: string): Promise<NewsArticle | null>;
  listEditorial(input: NewsEditorialListQuery): Promise<NewsEditorialListPage>;
  listCalendar(input: NewsCalendarQuery): Promise<NewsArticle[]>;
  saveDraft(input: SaveNewsDraft): Promise<NewsArticle | null>;
}
