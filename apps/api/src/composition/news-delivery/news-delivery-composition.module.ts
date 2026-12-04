/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Delivery Composition
 * 📄 File: apps/api/src/composition/news-delivery/news-delivery-composition.module.ts
 *
 * 🎯 Purpose:
 * Binds the News-owned semantic delivery port to explicit cross-owner read composition.
 *
 * 🧠 Responsibilities:
 * • keeps technical persistence adapters private to root assembly;
 * • exports only the consumer-owned semantic read capability.
 *
 * 🏗️ Architecture:
 * Root Nest assembly; no feature-to-feature service dependency or ORM business API.
 *
 * ⚠️ Important:
 * Global binding follows existing composition conventions; it is not a service locator.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ResearchLabModule } from '@api/modules/research-lab';
import { ForumModule } from '@api/modules/forum';
import { NEWS_SEARCH_SOURCE } from './news-search-source';
import { SharedSearchResolver } from './shared-search.resolver';
import { NewsAuthorCandidatesResolver } from './news-author-candidates.resolver';
import { NewsAuthorCandidatesService } from './infrastructure/news-author-candidates.service';
import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { AuthorizationModule } from '@api/core/authorization';
import { NEWS_DELIVERY_READER } from '@api/modules/news';
import {
  PrismaNewsDeliveryRepository,
  PrismaNewsSearchSession,
} from '@api/modules/news/infrastructure';
import { PrismaPublicProfileReader } from '@api/modules/users/infrastructure';
import { PrismaInteractionDeliveryReader } from '@api/modules/interactions/infrastructure';
import { PrismaNewsDeliveryReadUnit } from './infrastructure/prisma-news-delivery.read-unit';
import { NewsCategoryScope } from './infrastructure/news-category-scope';
import { ScopedNewsSearchSource } from './infrastructure/scoped-news-search.source';

@Global()
@Module({
  imports: [PrismaModule, AuthorizationModule, ResearchLabModule, ForumModule],
  providers: [
    SharedSearchResolver,
    NewsAuthorCandidatesResolver,
    NewsAuthorCandidatesService,
    { provide: NEWS_SEARCH_SOURCE, useClass: ScopedNewsSearchSource },
    PrismaNewsSearchSession,
    NewsCategoryScope,
    PrismaNewsDeliveryRepository,
    PrismaPublicProfileReader,
    PrismaInteractionDeliveryReader,
    { provide: NEWS_DELIVERY_READER, useClass: PrismaNewsDeliveryReadUnit },
  ],
  exports: [NEWS_DELIVERY_READER],
})
export class NewsDeliveryCompositionModule {}
