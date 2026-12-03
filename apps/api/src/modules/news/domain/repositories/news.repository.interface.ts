import type {
  CreateNewsDraft,
  NewsArticle,
  NewsEditorialListPage,
  NewsCalendarQuery,
  NewsEditorialListQuery,
  SaveNewsDraft,
} from '../types/news-article.type';

export const NEWS_REPOSITORY = Symbol('NEWS_REPOSITORY');

export interface NewsRepository {
  createDraft(input: CreateNewsDraft): Promise<NewsArticle>;
  findById(id: string): Promise<NewsArticle | null>;
  /** Category switches that apply to the article: false when any of its categories turns the capability off. */
  categoryGates(
    articleId: string,
  ): Promise<{ allowComments: boolean; allowRating: boolean }>;
  findBySlug(language: string, slug: string): Promise<NewsArticle | null>;
  listEditorial(input: NewsEditorialListQuery): Promise<NewsEditorialListPage>;
  listCalendar(input: NewsCalendarQuery): Promise<NewsArticle[]>;
  saveDraft(input: SaveNewsDraft): Promise<NewsArticle | null>;
}
