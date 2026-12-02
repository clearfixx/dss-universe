/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Research Lab
 * 📄 File: apps/api/src/modules/research-lab/research-lab.module.ts
 *
 * 🎯 Purpose:
 * Establishes the owner boundary before application use cases are introduced.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ResearchLabCommandResolver } from './research-lab-command.resolver';
import { ResearchLabReadResolver } from './research-lab-read.resolver';
import { ResearchCategoryCommandResolver } from './research-category-command.resolver';
import { ResearchCategoryService } from './infrastructure/research-category.service';
import { ResearchContainerCommandResolver } from './research-container-command.resolver';
import { ResearchContainerService } from './infrastructure/research-container.service';
import { ResearchNavigationService } from './infrastructure/research-navigation.service';
import { ResearchSubscriptionsService } from './infrastructure/research-subscriptions.service';
import { ResearchSubscriptionsResolver } from './research-subscriptions.resolver';
import {
  ResearchNavigationCommandResolver,
  ResearchNavigationReadResolver,
} from './research-navigation.resolver';
import { ResearchLabDelivery } from './infrastructure/research-lab-delivery';
import { RESEARCH_INTERACTION_DECISIONS } from './contracts/research-interaction-decisions';
import { RESEARCH_ACTIVITY_VISIBILITY } from './contracts/research-activity-visibility';
import { RESEARCH_REVIEW_VISIBILITY } from './contracts/research-review-visibility';
import { RESEARCH_SEARCH_SOURCE } from './contracts/research-search-source';
import { ResearchLabSearch } from './infrastructure/research-lab-search';
import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@api/core/authorization';
import { EditorModule } from '@api/modules/editor';
import { ResearchLabService } from './infrastructure/prisma-research-lab-workflow';
import { RESEARCH_LAB_AUTHORITY_DECISIONS } from './contracts/research-lab-authority.contract';
import { ResearchLabAuthorityAdapter } from './infrastructure/research-lab-authority.adapter';
import { ResearchLabFilesController } from './presentation/research-lab-files.controller';
import { ResearchInternalLinkResolver } from './research-internal-link.resolver';
import { ResearchInternalLinkService } from './infrastructure/research-internal-link.service';
import { UsersModule } from '@api/modules/users';

@Module({
  imports: [AuthorizationModule, EditorModule, UsersModule],
  providers: [
    { provide: RESEARCH_SEARCH_SOURCE, useClass: ResearchLabSearch },
    {
      provide: RESEARCH_INTERACTION_DECISIONS,
      useExisting: ResearchLabDelivery,
    },
    {
      provide: RESEARCH_ACTIVITY_VISIBILITY,
      useExisting: ResearchLabDelivery,
    },
    {
      provide: RESEARCH_REVIEW_VISIBILITY,
      useExisting: ResearchLabDelivery,
    },
    ResearchLabCommandResolver,
    ResearchCategoryCommandResolver,
    ResearchCategoryService,
    ResearchContainerCommandResolver,
    ResearchContainerService,
    ResearchNavigationService,
    ResearchSubscriptionsService,
    ResearchSubscriptionsResolver,
    ResearchNavigationCommandResolver,
    ResearchNavigationReadResolver,
    ResearchInternalLinkResolver,
    ResearchInternalLinkService,
    ResearchLabReadResolver,
    ResearchLabDelivery,
    ResearchLabService,
    ResearchLabAuthorityAdapter,
    {
      provide: RESEARCH_LAB_AUTHORITY_DECISIONS,
      useExisting: ResearchLabAuthorityAdapter,
    },
  ],
  controllers: [ResearchLabFilesController],
  exports: [
    RESEARCH_SEARCH_SOURCE,
    ResearchLabService,
    RESEARCH_INTERACTION_DECISIONS,
    RESEARCH_ACTIVITY_VISIBILITY,
    RESEARCH_REVIEW_VISIBILITY,
  ],
})
export class ResearchLabModule {}
