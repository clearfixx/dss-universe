/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/application/services/news-category-visibility.service.ts
 *
 * 🎯 Purpose:
 * Application entry point of the News category access rules: builds the viewer
 * context and applies the domain rules to categories. Used by every News read,
 * search, interaction and assignment decision.
 *
 * ⚠️ Important:
 * The access decision itself lives in the domain rules (news-category.rules.ts).
 * Callers that need snapshot consistency pass the category facts they read in
 * their own transaction into hiddenAmong. Any authorization failure propagates:
 * callers fail closed.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  ACCESS_CAPABILITY_DECISIONS,
  SUBJECT_ACCESS_READER,
  type AccessCapabilityDecisions,
  type SubjectAccessReader,
} from '@api/core/authorization';
import {
  hiddenNewsCategoriesFor,
  newsCategoryViewerFor,
  newsCategoryVisibleTo,
  type NewsCategoryAccessFacts,
  type NewsCategoryViewer,
  type NewsCategoryVisibilityInput,
} from '../../domain/rules/news-category.rules';
import {
  NEWS_REPOSITORY,
  type NewsCategoryAssignmentFact,
  type NewsRepository,
} from '../../domain/repositories/news.repository.interface';

@Injectable()
export class NewsCategoryVisibilityService {
  private readonly access: NewsCategoryAccessFacts;

  constructor(
    @Inject(NEWS_REPOSITORY) private readonly news: NewsRepository,
    @Inject(ACCESS_CAPABILITY_DECISIONS)
    access: AccessCapabilityDecisions,
    @Inject(SUBJECT_ACCESS_READER)
    subjects: SubjectAccessReader,
  ) {
    this.access = {
      audience: (subjectId, at) => access.audience(subjectId, at),
      getAccessProfileByUserId: (subjectId) =>
        subjects.getAccessProfileByUserId(subjectId),
    };
  }

  /** The viewer context: guests have none; subjects get their audience and roles. */
  viewerOf(viewerId?: string): Promise<NewsCategoryViewer> {
    return newsCategoryViewerFor(this.access, viewerId);
  }

  /** Ids of the categories the viewer must not see, from facts the caller has read. */
  hiddenAmong(
    categories: readonly NewsCategoryVisibilityInput[],
    viewerId?: string,
  ): Promise<string[]> {
    return hiddenNewsCategoriesFor(categories, this.access, viewerId);
  }

  async hiddenCategoryIds(viewerId?: string): Promise<string[]> {
    return this.hiddenAmong(
      await this.news.categoryVisibilityFacts(),
      viewerId,
    );
  }

  /**
   * A category may be assigned only while it is active, visible to the acting
   * editor and accepts the post type. Assignment is not a content-read right.
   */
  async assertAssignable(
    categoryId: string,
    postType: string,
    actorId: string,
  ): Promise<void> {
    const category: NewsCategoryAssignmentFact | undefined = (
      await this.news.categoryVisibilityFacts()
    ).find(({ id }) => id === categoryId);
    if (!category || !category.isActive) {
      throw new BadRequestException('News category is not available.');
    }
    if (!newsCategoryVisibleTo(category, await this.viewerOf(actorId))) {
      throw new ForbiddenException(
        'News category is not available to this editor.',
      );
    }
    if (!category.allowedPostTypes.includes(postType)) {
      throw new BadRequestException(
        'News category does not accept this post type.',
      );
    }
  }
}
