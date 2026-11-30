/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/domain/community-pulse.rules.ts
 *
 * 🎯 Purpose:
 * Rules of the "who is on the forum" block: birthdays and role colours.
 *
 * ⚠️ Important:
 * Birthdays carry no year (owner 2026-11-30). "Today" is the day in Kyiv;
 * people born on 29 February celebrate on the 28th in common years.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type PulseRole = 'ADMIN' | 'MODERATOR' | 'CONTRIBUTOR' | 'MEMBER';

const RANK: Record<PulseRole, number> = {
  ADMIN: 0,
  MODERATOR: 1,
  CONTRIBUTOR: 2,
  MEMBER: 3,
};

export function pulseRole(roles: readonly string[]): PulseRole {
  const held = new Set(roles.map((role) => role.toLowerCase()));
  if (held.has('owner') || held.has('admin')) return 'ADMIN';
  if (held.has('moderator')) return 'MODERATOR';
  return held.has('contributor') ? 'CONTRIBUTOR' : 'MEMBER';
}

/** Team first, then by name. */
export function byRoleThenName(
  first: { role: PulseRole; username: string },
  second: { role: PulseRole; username: string },
): number {
  return (
    RANK[first.role] - RANK[second.role] ||
    first.username.localeCompare(second.username)
  );
}

export type Birthday = { day: number; month: number };

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isBirthday({ day, month }: Birthday): boolean {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= (DAYS_IN_MONTH[month - 1] ?? 0)
  );
}

/** The birthdays celebrated on the Kyiv calendar day of `now`. */
export function birthdaysOn(now: Date): Birthday[] {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)!.value);
  const [year, month, day] = [value('year'), value('month'), value('day')];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return month === 2 && day === 28 && !leap
    ? [
        { day: 28, month: 2 },
        { day: 29, month: 2 },
      ]
    : [{ day, month }];
}
