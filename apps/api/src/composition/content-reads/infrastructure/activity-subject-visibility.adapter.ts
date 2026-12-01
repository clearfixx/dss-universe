/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Content Read Integration
 * 📄 File: apps/api/src/composition/content-reads/infrastructure/activity-subject-visibility.adapter.ts
 *
 * 🎯 Purpose:
 * Lets Activity ask Forum which forum entries a viewer may see now.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import type {
  ActivitySubjectRef,
  ActivitySubjectVisibilityReader,
} from '@api/modules/activity';
import {
  FORUM_SUBJECT_VISIBILITY,
  type ForumSubjectRef,
  type ForumSubjectVisibility,
} from '@api/modules/forum';
import {
  RESEARCH_ACTIVITY_VISIBILITY,
  type ResearchActivityVisibility,
} from '@api/modules/research-lab';

const FORUM_MODULE = 'FORUM';
const FORUM_TYPES = new Set(['ForumTopic', 'ForumPost']);
const RESEARCH_MODULE = 'RESEARCH_LAB';

@Injectable()
export class ActivitySubjectVisibilityAdapter implements ActivitySubjectVisibilityReader {
  readonly ownerCheckedModules: ReadonlySet<string> = new Set([
    FORUM_MODULE,
    RESEARCH_MODULE,
  ]);

  constructor(
    @Inject(FORUM_SUBJECT_VISIBILITY)
    private readonly forum: ForumSubjectVisibility,
    @Inject(RESEARCH_ACTIVITY_VISIBILITY)
    private readonly research: ResearchActivityVisibility,
  ) {}

  async visibleKeys(
    viewerId: string | null,
    subjects: readonly ActivitySubjectRef[],
  ): Promise<ReadonlySet<string>> {
    const forumSubjects: ForumSubjectRef[] = subjects
      .filter(
        (subject) =>
          subject.module === FORUM_MODULE &&
          FORUM_TYPES.has(subject.subjectType),
      )
      .map((subject) => ({
        subjectType: subject.subjectType as ForumSubjectRef['subjectType'],
        subjectId: subject.subjectId,
      }));
    const researchSubjects = subjects
      .filter(
        (subject) =>
          subject.module === RESEARCH_MODULE &&
          subject.subjectType === 'ResearchPage',
      )
      .map((subject) => ({
        pageId: subject.subjectId,
        factId: subject.metadata?.factId,
      }))
      .filter(
        (subject): subject is { pageId: string; factId: string } =>
          typeof subject.factId === 'string',
      );
    const [forumKeys, researchKeys] = await Promise.all([
      forumSubjects.length
        ? this.forum.visibleSubjects(viewerId, forumSubjects)
        : Promise.resolve(new Set<string>()),
      researchSubjects.length
        ? this.research.visiblePublications(viewerId, researchSubjects)
        : Promise.resolve(new Set<string>()),
    ]);
    return new Set([
      ...forumKeys,
      ...[...researchKeys].map((key) => `ResearchPage:${key}`),
    ]);
  }
}
