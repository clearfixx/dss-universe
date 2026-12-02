export {
  RESEARCH_LAB_AUTHORITY_DECISIONS,
  type ResearchLabAuthorityDecisions,
} from './contracts/research-lab-authority.contract';
export { ResearchLabModule } from './research-lab.module';
export { ResearchPublicationCountModule } from './research-publication-count.module';
export {
  RESEARCH_PUBLICATION_COUNT,
  type ResearchPublicationCount,
} from './contracts/research-publication-count';
export {
  RESEARCH_ACTIVITY_VISIBILITY,
  type ResearchActivityVisibility,
  type ResearchActivityPublicationRef,
} from './contracts/research-activity-visibility';
export {
  RESEARCH_REVIEW_VISIBILITY,
  type ResearchReviewVisibility,
  type ResearchReviewRef,
} from './contracts/research-review-visibility';
export type {
  CreateResearchDraft,
  SaveResearchDraft,
  SubmitResearchDraft,
  ReviewResearchRevision,
  ResearchPublicationCommand,
  RollbackResearchPage,
  ResearchDraftResult,
  ResearchRevisionResult,
} from './application/research-lab.commands';
export {
  ResearchLabCommandError,
  type ResearchLabCommandErrorCode,
} from './domain/errors/research-lab-command.error';
export {
  RESEARCH_INTERACTION_DECISIONS,
  type ResearchInteractionDecisions,
} from './contracts/research-interaction-decisions';
export {
  RESEARCH_SEARCH_SOURCE,
  type ResearchSearchSource,
} from './contracts/research-search-source';
