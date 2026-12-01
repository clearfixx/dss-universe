/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/application/services/community-pulse.service.ts
 *
 * 🎯 Purpose:
 * Builds the "who is on the forum" block (owner 2026-11-30): who is online,
 * the newest member, the online record and today's birthdays.
 *
 * ⚠️ Important:
 * Counts include everybody; names respect profile privacy. A member who
 * hides the online status is counted but never named. Guests see names of
 * public profiles only. The block must survive a Redis outage.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import {
  birthdaysOn,
  byRoleThenName,
  isBirthday,
  pulseRole,
  type PulseRole,
} from '../../domain/community-pulse.rules';
import {
  COMMUNITY_PULSE_REPOSITORY,
  type BirthdaySettings,
  type CommunityPulseRepository,
  type PresenceRecord,
  type PulsePerson,
} from '../../domain/repositories/community-pulse.repository.interface';
import { UserPresenceService } from './user-presence.service';
import { UserPrivacyService } from './user-privacy.service';

export const PULSE_NAMES_LIMIT = 30;
const BIRTHDAYS_LIMIT = 50;
/** Newest accounts looked through for one the viewer may see. */
const NEWEST_WINDOW = 20;

export type PulseMember = {
  id: string;
  username: string;
  displayName: string | null;
  role: PulseRole;
};

export type CommunityPulse = {
  totalOnline: number;
  onlineMembers: number;
  onlineGuests: number;
  online: PulseMember[];
  record: PresenceRecord | null;
  newestMember: PulseMember | null;
  birthdays: PulseMember[];
};

const member = ({ roles, ...rest }: PulsePerson): PulseMember => ({
  ...rest,
  role: pulseRole(roles),
});

@Injectable()
export class CommunityPulseService {
  constructor(
    @Inject(COMMUNITY_PULSE_REPOSITORY)
    private readonly pulse: CommunityPulseRepository,
    private readonly presence: UserPresenceService,
    private readonly privacy: UserPrivacyService,
  ) {}

  async read(viewerId?: string, now = new Date()): Promise<CommunityPulse> {
    const { memberIds, guests } = await this.presence.online();
    const [statuses, record, newest, celebrating] = await Promise.all([
      this.presence.visibleStatuses(memberIds, viewerId),
      this.pulse.raiseRecord(memberIds.length + guests, now),
      this.pulse.newest(NEWEST_WINDOW),
      this.pulse.celebrating(birthdaysOn(now), BIRTHDAYS_LIMIT),
    ]);
    const [online, newcomers, birthdays] = await Promise.all([
      this.pulse.people(memberIds.filter((id) => statuses.get(id) === true)),
      this.nameable(newest, viewerId),
      this.nameable(celebrating, viewerId),
    ]);
    return {
      totalOnline: memberIds.length + guests,
      onlineMembers: memberIds.length,
      onlineGuests: guests,
      online: online
        .map(member)
        .sort(byRoleThenName)
        .slice(0, PULSE_NAMES_LIMIT),
      record,
      newestMember: newcomers[0] ?? null,
      birthdays,
    };
  }

  /** A visitor arrived: the record may have just been beaten. */
  async noteVisit(now = new Date()): Promise<void> {
    const { memberIds, guests } = await this.presence.online();
    await this.pulse.raiseRecord(memberIds.length + guests, now);
  }

  birthday(userId: string): Promise<BirthdaySettings> {
    return this.pulse.birthday(userId);
  }

  async saveBirthday(
    userId: string,
    input: BirthdaySettings,
  ): Promise<BirthdaySettings> {
    const empty = input.day === null && input.month === null;
    if (
      !empty &&
      !(
        input.day !== null &&
        input.month !== null &&
        isBirthday({ day: input.day, month: input.month })
      )
    ) {
      throw new BadRequestException('Enter a real day and month, or neither.');
    }
    const settings = { ...input, visible: !empty && input.visible };
    await this.pulse.saveBirthday(userId, settings);
    return settings;
  }

  private async nameable(
    people: readonly PulsePerson[],
    viewerId?: string,
  ): Promise<PulseMember[]> {
    if (people.length === 0) return [];
    const privacy = await this.privacy.getMany(people.map(({ id }) => id));
    return people
      .filter(({ id }) => {
        const visibility = privacy.get(id)?.profileVisibility;
        return (
          id === viewerId ||
          visibility === 'PUBLIC' ||
          (visibility === 'MEMBERS' && Boolean(viewerId))
        );
      })
      .map(member);
  }
}
