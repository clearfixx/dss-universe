/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition
 * 📄 File: apps/api/src/composition/news-delivery/infrastructure/news-category-scope.ts
 *
 * 🎯 Purpose:
 * Snapshot adapter for the News category scope. Reads the category facts inside
 * the caller's transaction and applies the News domain decision to them, so the
 * catalog and the global search decide with the same rule and the same data.
 *
 * ⚠️ Important:
 * The rule is not defined here: it is hiddenNewsCategoriesFor in the News domain.
 * Only the snapshot fact read and the authorization ports are wired here. Any
 * failure propagates: callers fail closed.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ACCESS_CAPABILITY_DECISIONS,
  SUBJECT_ACCESS_READER,
  type AccessCapabilityDecisions,
  type SubjectAccessReader,
} from '@api/core/authorization';
import { hiddenNewsCategoriesFor } from '@api/modules/news/domain/rules/news-category.rules';
import { PrismaNewsSearchSession } from '@api/modules/news/infrastructure';

@Injectable()
export class NewsCategoryScope {
  constructor(
    private readonly categories: PrismaNewsSearchSession,
    @Inject(ACCESS_CAPABILITY_DECISIONS)
    private readonly access: AccessCapabilityDecisions,
    @Inject(SUBJECT_ACCESS_READER)
    private readonly subjects: SubjectAccessReader,
  ) {}

  async hiddenCategoryIds(
    transaction: Prisma.TransactionClient,
    viewerId?: string,
  ): Promise<string[]> {
    return hiddenNewsCategoriesFor(
      await this.categories.categoryVisibilityFacts(transaction),
      {
        audience: (subjectId, at) => this.access.audience(subjectId, at),
        getAccessProfileByUserId: (subjectId) =>
          this.subjects.getAccessProfileByUserId(subjectId),
      },
      viewerId,
    );
  }
}
