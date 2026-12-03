import type {
  NewsEditorialTransition,
  NewsEditorialTransitionResult,
} from '../types/news-editorial.type';

export const NEWS_WORKFLOW_REPOSITORY = Symbol('NEWS_WORKFLOW_REPOSITORY');

export interface NewsWorkflowRepository {
  transition(
    input: NewsEditorialTransition,
  ): Promise<NewsEditorialTransitionResult | null>;
  publishDue(
    now: Date,
    limit: number,
  ): Promise<NewsEditorialTransitionResult[]>;
  /** Changes the byline of an article; the change is audited. */
  setAuthor(input: {
    articleId: string;
    actorId: string;
    authorId: string;
  }): Promise<{ previousAuthorId: string; authorId: string }>;
}
