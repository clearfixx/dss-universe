import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  GraphQLISODateTime,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { NewsAdminRoleGuard } from './guards/news-admin-role.guard';
import { Permission, PermissionsService } from '@api/core/authorization';
import { NewsService } from '../../application/services/news.service';
import { editorialActionsFor } from '../../domain/rules/news-editorial-actions.rules';
import { NewsWorkflowService } from '../../application/services/news-workflow.service';
import type { NewsArticle } from '../../domain/types/news-article.type';
import type {
  NewsEditorialDecision,
  NewsEditorialTransitionResult,
} from '../../domain/types/news-editorial.type';
import {
  NewsPostTypeModel,
  NewsVisibilityModel,
} from './models/news-delivery.enums';
import {
  NewsArticleStatusModel,
  NewsEditorialActionModel,
} from './models/news-editorial.enums';
import {
  NewsEditorialArticleModel,
  NewsEditorialAccessModel,
  NewsEditorialDecisionModel,
  NewsEditorialTransitionModel,
  NewsEditorialPageModel,
} from './models/news-editorial.model';
import {
  NewsEditorialBrowseInput,
  CreateNewsDraftInput,
  SaveNewsDraftInput,
  NewsDecisionInput,
  ScheduleNewsInput,
  PublishNewsInput,
} from './inputs/news-editorial.input';

@Resolver(() => NewsEditorialArticleModel)
@UseGuards(JwtAuthGuard)
export class NewsEditorialResolver {
  constructor(
    private readonly news: NewsService,
    private readonly workflow: NewsWorkflowService,
    private readonly permissions: PermissionsService,
  ) {}

  @Query(() => NewsEditorialPageModel)
  async editorialNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input', { nullable: true }) input?: NewsEditorialBrowseInput,
  ): Promise<NewsEditorialPageModel> {
    const profile = await this.permissions.getAccessProfileByUserId(actor.id);
    const includeAll =
      profile.permissions.includes(Permission.NewsReview) ||
      profile.permissions.includes(Permission.NewsPublish);
    const result = await this.news.listEditorial({
      actorId: actor.id,
      includeAll,
      statuses: input?.statuses,
      page: input?.page ?? 1,
      pageSize: input?.pageSize ?? 20,
    });
    return {
      ...result,
      items: result.items.map((item) => this.toArticle(item)),
    };
  }

  @Query(() => [NewsEditorialArticleModel])
  async newsCalendar(
    @AuthUser() actor: AuthenticatedUser,
    @Args('from', { type: () => GraphQLISODateTime }) from: Date,
    @Args('to', { type: () => GraphQLISODateTime }) to: Date,
  ): Promise<NewsEditorialArticleModel[]> {
    if (!(from < to) || to.getTime() - from.getTime() > 62 * 86_400_000) {
      throw new BadRequestException(
        'Calendar range must be ordered and at most 62 days.',
      );
    }
    const profile = await this.permissions.getAccessProfileByUserId(actor.id);
    const includeAll =
      profile.permissions.includes(Permission.NewsReview) ||
      profile.permissions.includes(Permission.NewsPublish);
    const items = await this.news.listCalendar({
      actorId: actor.id,
      includeAll,
      from,
      to,
    });
    return items.map((item) => this.toArticle(item));
  }

  @Query(() => NewsEditorialArticleModel)
  async newsEditorialArticle(
    @AuthUser() actor: AuthenticatedUser,
    @Args('articleId', { type: () => ID }) articleId: string,
  ): Promise<NewsEditorialArticleModel> {
    const article = await this.news.findById(articleId);
    if (!article) throw new NotFoundException('News article was not found.');
    await this.assertCanReadEditorial(actor.id, article);
    return this.toArticle(article);
  }

  @Mutation(() => NewsEditorialArticleModel)
  async createNewsDraft(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateNewsDraftInput,
  ): Promise<NewsEditorialArticleModel> {
    const canPublish = await this.canPublishNews(actor.id);
    if (!canPublish && input.scheduledFor) {
      throw new ForbiddenException(
        'Only News publishers may set a publication date.',
      );
    }
    let authorId = actor.id;
    if (input.authorId && input.authorId !== actor.id) {
      // Only publishers may create News on behalf of another user.
      const profile = await this.permissions.getAccessProfileByUserId(actor.id);
      if (!profile.permissions.includes(Permission.NewsPublish)) {
        throw new ForbiddenException(
          'Only News publishers may choose another author.',
        );
      }
      authorId = input.authorId;
    }
    const article = await this.news.createDraft({
      actorId: actor.id,
      authorId,
      postType: input.postType,
      visibility: input.visibility,
      language: input.language,
      slug: input.slug,
      title: input.title,
      shortText: input.shortText,
      documentJson: input.documentJson,
      templateData: this.parseTemplate(input.templateDataJson),
      coverMediaId: input.coverMediaId ?? null,
      allowComments: input.allowComments ?? true,
      categoryId: input.categoryId ?? null,
      tagNames: input.tagNames ?? [],
      shortDocumentJson: input.shortDocumentJson ?? null,
      scheduledFor: canPublish ? (input.scheduledFor ?? null) : null,
    });
    return this.toArticle(article);
  }

  @Mutation(() => NewsEditorialArticleModel)
  async saveNewsDraft(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: SaveNewsDraftInput,
  ): Promise<NewsEditorialArticleModel> {
    const canPublish = await this.canPublishNews(actor.id);
    if (!canPublish && input.scheduledFor) {
      throw new ForbiddenException(
        'Only News publishers may set a publication date.',
      );
    }
    const article = await this.news.saveDraft(
      actor.id,
      {
        articleId: input.articleId,
        baseVersion: input.baseVersion,
        changeSummary: input.changeSummary ?? null,
        postType: input.postType,
        visibility: input.visibility,
        language: input.language,
        slug: input.slug,
        title: input.title,
        shortText: input.shortText,
        documentJson: input.documentJson,
        templateData: this.parseTemplate(input.templateDataJson),
        coverMediaId: input.coverMediaId ?? null,
        allowComments: input.allowComments ?? true,
        categoryId: input.categoryId ?? null,
        tagNames: input.tagNames ?? [],
        shortDocumentJson: input.shortDocumentJson ?? null,
        // Only publishers change the planned date; undefined keeps the stored one.
        scheduledFor: canPublish ? input.scheduledFor : undefined,
      },
      { canEditAny: await this.canEditAnyNews(actor.id) },
    );
    return this.toArticle(article);
  }

  @Mutation(() => NewsEditorialTransitionModel)
  async submitNewsForReview(
    @AuthUser() actor: AuthenticatedUser,
    @Args('articleId', { type: () => ID }) articleId: string,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(await this.workflow.submit(actor.id, articleId));
  }

  @RequireAdminOperation()
  @Mutation(() => NewsEditorialArticleModel)
  @UseGuards(NewsAdminRoleGuard)
  async setNewsArticleAuthor(
    @AuthUser() actor: AuthenticatedUser,
    @Args('articleId', { type: () => ID }) articleId: string,
    @Args('authorId', { type: () => ID }) authorId: string,
  ): Promise<NewsEditorialArticleModel> {
    return this.toArticle(
      await this.workflow.setAuthor(actor.id, articleId, authorId),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => NewsEditorialTransitionModel)
  @UseGuards(NewsAdminRoleGuard)
  async unpublishNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('articleId', { type: () => ID }) articleId: string,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.unpublish(actor.id, articleId),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => NewsEditorialTransitionModel)
  @UseGuards(NewsAdminRoleGuard)
  async archiveNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('articleId', { type: () => ID }) articleId: string,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(await this.workflow.archive(actor.id, articleId));
  }

  @Mutation(() => NewsEditorialTransitionModel)
  async requestNewsChanges(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: NewsDecisionInput,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.requestChanges(
        actor.id,
        input.articleId,
        input.reason ?? '',
      ),
    );
  }

  @Mutation(() => NewsEditorialTransitionModel)
  async approveNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: NewsDecisionInput,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.approve(actor.id, input.articleId, input.reason),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => NewsEditorialTransitionModel)
  async publishNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: PublishNewsInput,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.publish(
        actor.id,
        input.articleId,
        input.displayPublishedAt,
      ),
    );
  }

  @Mutation(() => NewsEditorialTransitionModel)
  async scheduleNews(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: ScheduleNewsInput,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.schedule(
        actor.id,
        input.articleId,
        input.scheduledFor,
        input.displayPublishedAt,
      ),
    );
  }

  @Mutation(() => NewsEditorialTransitionModel)
  async cancelNewsSchedule(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: NewsDecisionInput,
  ): Promise<NewsEditorialTransitionModel> {
    return this.toTransition(
      await this.workflow.cancelSchedule(
        actor.id,
        input.articleId,
        input.reason ?? '',
      ),
    );
  }

  /** News publishers and reviewers may edit drafts they did not write. */
  /** Publishers may pick the author and plan publication; nobody else may. */
  private async canPublishNews(actorId: string): Promise<boolean> {
    const profile = await this.permissions.getAccessProfileByUserId(actorId);
    return profile.permissions.includes(Permission.NewsPublish);
  }

  @Query(() => NewsEditorialAccessModel)
  async newsEditorialAccess(
    @AuthUser() actor: AuthenticatedUser,
  ): Promise<NewsEditorialAccessModel> {
    const profile = await this.permissions.getAccessProfileByUserId(actor.id);
    return {
      canPublish: profile.permissions.includes(Permission.NewsPublish),
      canReview: profile.permissions.includes(Permission.NewsReview),
    };
  }

  private async canEditAnyNews(actorId: string): Promise<boolean> {
    const profile = await this.permissions.getAccessProfileByUserId(actorId);
    return (
      profile.permissions.includes(Permission.NewsPublish) ||
      profile.permissions.includes(Permission.NewsReview)
    );
  }

  private parseTemplate(value?: string): unknown {
    if (!value) return {};
    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw new BadRequestException('News template data must be valid JSON.');
    }
  }

  private async assertCanReadEditorial(
    actorId: string,
    article: NewsArticle,
  ): Promise<void> {
    if (article.authorId === actorId) return;
    const profile = await this.permissions.getAccessProfileByUserId(actorId);
    if (
      !profile.permissions.includes(Permission.NewsReview) &&
      !profile.permissions.includes(Permission.NewsPublish)
    ) {
      throw new ForbiddenException('News editorial access was denied.');
    }
  }

  /** The editorial actions this viewer may run now; the server still re-checks each one. */
  @ResolveField(() => [String])
  async availableActions(
    @Parent() article: NewsEditorialArticleModel,
    @AuthUser() actor: AuthenticatedUser,
  ): Promise<string[]> {
    const profile = await this.permissions.getAccessProfileByUserId(actor.id);
    const canReview = profile.permissions.includes(Permission.NewsReview);
    const canPublish = profile.permissions.includes(Permission.NewsPublish);
    return editorialActionsFor(article.status, {
      isAuthor: article.authorId === actor.id,
      canManageAny: canReview || canPublish,
      canReview,
      canPublish,
    });
  }

  private toArticle(article: NewsArticle): NewsEditorialArticleModel {
    return {
      ...article,
      postType: article.postType as NewsPostTypeModel,
      status: article.status as NewsArticleStatusModel,
      visibility: article.visibility as NewsVisibilityModel,
      documentJson: JSON.stringify(article.document),
      shortDocumentJson: article.shortDocument
        ? JSON.stringify(article.shortDocument)
        : null,
      templateDataJson: JSON.stringify(article.templateData ?? {}),
    };
  }

  private toTransition(
    result: NewsEditorialTransitionResult,
  ): NewsEditorialTransitionModel {
    return {
      article: this.toArticle(result.article),
      decision: this.toDecision(result.decision),
    };
  }

  private toDecision(
    decision: NewsEditorialDecision,
  ): NewsEditorialDecisionModel {
    return {
      ...decision,
      action: decision.action as NewsEditorialActionModel,
    };
  }
}
