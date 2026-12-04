/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/application/services/news-interaction.policy.ts
 *
 * 🎯 Purpose:
 * Evaluates owner-side News capabilities without knowing the interaction registry.
 *
 * 🧠 Responsibilities:
 * • retains current publication, audience and interaction-flag decisions in News;
 * • verifies minimal article/target coordinates before allowing a capability.
 *
 * 🏗️ Architecture:
 * Private News policy implementing its own published decision contract.
 *
 * ⚠️ Important:
 * A guest never acquires membership from an interaction or visitor identifier.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';

import type {
  NewsInteractionDecisions,
  NewsInteractionRequest,
  NewsInteractionDecision,
} from '../../contracts/news-interaction-decisions.contract';
import {
  NEWS_REPOSITORY,
  type NewsRepository,
} from '../../domain/repositories/news.repository.interface';
import { NewsCategoryVisibilityService } from './news-category-visibility.service';

@Injectable()
export class NewsInteractionPolicy implements NewsInteractionDecisions {
  constructor(
    @Inject(NEWS_REPOSITORY) private readonly news: NewsRepository,
    private readonly visibility: NewsCategoryVisibilityService,
  ) {}

  async authorize({
    articleId,
    interactionTargetId,
    viewer,
    viewerId,
    capability,
  }: NewsInteractionRequest): Promise<NewsInteractionDecision> {
    if (viewer !== 'GUEST' && viewer !== 'AUTHENTICATED') {
      return { allowed: false, reason: 'NEWS_VIEWER_CONTEXT_INVALID' };
    }
    const article = await this.news.findById(articleId);
    if (!article || article.interactionTargetId !== interactionTargetId) {
      return { allowed: false, reason: 'OWNER_RECORD_UNAVAILABLE' };
    }
    if (article.status !== 'PUBLISHED' || !article.publishedAt) {
      return { allowed: false, reason: 'NEWS_NOT_PUBLISHED' };
    }
    if (
      article.visibility !== 'PUBLIC' &&
      !(article.visibility === 'MEMBERS' && viewer === 'AUTHENTICATED')
    ) {
      return { allowed: false, reason: 'NEWS_AUDIENCE_RESTRICTED' };
    }
    const gates = await this.news.categoryGates(articleId);
    // A switched-off or restricted category hides its articles from every interaction.
    if (gates.categoryIds.length > 0) {
      const hidden = await this.visibility.hiddenCategoryIds(
        viewer === 'AUTHENTICATED' ? viewerId : undefined,
      );
      if (gates.categoryIds.some((id) => hidden.includes(id))) {
        return { allowed: false, reason: 'NEWS_CATEGORY_UNAVAILABLE' };
      }
    }
    if (
      capability === 'COMMENT' &&
      (!article.allowComments || !gates.allowComments)
    ) {
      return { allowed: false, reason: 'NEWS_COMMENTS_DISABLED' };
    }
    if (
      capability === 'REACT' &&
      (!article.allowRating || !gates.allowRating)
    ) {
      return { allowed: false, reason: 'NEWS_RATING_DISABLED' };
    }
    if (capability === 'SHARE' && !article.allowSharing) {
      return { allowed: false, reason: 'NEWS_SHARING_DISABLED' };
    }
    return { allowed: true };
  }
}
