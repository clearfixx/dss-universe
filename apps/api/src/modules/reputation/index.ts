/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Reputation
 * 📄 File: apps/api/src/modules/reputation/index.ts
 *
 * 🎯 Purpose:
 * Exposes the stable public boundary of the Reputation module.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export { ReputationModule } from './reputation.module';
export {
  REPUTATION_CHANGE_VISIBILITY,
  type ReputationChangeVisibility,
} from './contracts/reputation-change-visibility.contract';
export type {
  ReputationQualificationEvent,
  ReputationProducerFact,
  ReputationQualificationView,
} from './domain/types/reputation-qualification.type';
export {
  REPUTATION_WRITE_TRANSACTION,
  type ReputationWriteTransaction,
} from './contracts/reputation-write-transaction.port';
export type { CreateReputationEntry } from './domain/types/reputation.type';
export {
  REPUTATION_ENTRY_READER,
  type ReputationEntryReader,
} from './contracts/reputation-entry-reader.port';
export type {
  ReputationEntry,
  ReputationActor,
} from './domain/types/reputation.type';
export {
  REPUTATION_TOTAL_READER,
  type ReputationTotalReader,
} from './contracts/reputation-total-reader.contract';
export {
  REPUTATION_ACCOUNT_READER,
  type ReputationAccountReader,
  type ReputationAccountEvidence,
} from './contracts/account-evidence.port';
export {
  REPUTATION_SOURCE_READER,
  REPUTATION_SOURCE_TYPES,
  reputationSourceKey,
  type ReputationSourceReader,
  type ReputationSourceRef,
  type ReputationSourceStatus,
  type ReputationSourceType,
} from './contracts/reputation-source.port';
export {
  REPUTATION_BLOCK_READER,
  type ReputationBlockReader,
} from './contracts/block-decision.port';
export {
  REPUTATION_PROFILE_EXISTENCE,
  type ReputationProfileExistence,
} from './contracts/profile-existence.port';

/**
 * Small public doors keep large ledgers from leaking into the corridor.
 */
