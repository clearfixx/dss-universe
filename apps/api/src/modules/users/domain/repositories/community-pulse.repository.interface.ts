/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/domain/repositories/community-pulse.repository.interface.ts
 *
 * 🎯 Purpose:
 * Persistence of the community block: people to name, the online record and
 * the owner's birthday.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Birthday } from '../community-pulse.rules';

export type PulsePerson = {
  id: string;
  username: string;
  displayName: string | null;
  roles: string[];
};

export type PresenceRecord = { count: number; reachedAt: Date };

export type BirthdaySettings = {
  day: number | null;
  month: number | null;
  visible: boolean;
};

export const COMMUNITY_PULSE_REPOSITORY = Symbol('COMMUNITY_PULSE_REPOSITORY');

export interface CommunityPulseRepository {
  /** Active people among these ids. */
  people(ids: readonly string[]): Promise<PulsePerson[]>;
  /** Newest active members, newest first. */
  newest(limit: number): Promise<PulsePerson[]>;
  /** Active members who agreed to show a birthday on one of these days. */
  celebrating(days: readonly Birthday[], limit: number): Promise<PulsePerson[]>;
  /** Keeps the larger count and returns the standing record. */
  raiseRecord(count: number, at: Date): Promise<PresenceRecord | null>;
  birthday(userId: string): Promise<BirthdaySettings>;
  saveBirthday(userId: string, settings: BirthdaySettings): Promise<void>;
}
