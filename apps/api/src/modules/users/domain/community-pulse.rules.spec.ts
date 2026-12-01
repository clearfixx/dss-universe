/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/domain/community-pulse.rules.spec.ts
 *
 * 🎯 Purpose:
 * Verifies birthday and role rules of the community block.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  birthdaysOn,
  byRoleThenName,
  isBirthday,
  pulseRole,
} from './community-pulse.rules';

describe('community pulse rules', () => {
  it('takes the calendar day in Kyiv', () => {
    // 22:30 UTC is already the next day in Kyiv.
    expect(birthdaysOn(new Date('2026-03-14T22:30:00Z'))).toEqual([
      { day: 15, month: 3 },
    ]);
  });

  it('celebrates 29 February on the 28th in common years only', () => {
    expect(birthdaysOn(new Date('2027-02-28T12:00:00Z'))).toHaveLength(2);
    expect(birthdaysOn(new Date('2028-02-28T12:00:00Z'))).toEqual([
      { day: 28, month: 2 },
    ]);
    expect(birthdaysOn(new Date('2028-02-29T12:00:00Z'))).toEqual([
      { day: 29, month: 2 },
    ]);
  });

  it.each([
    [29, 2, true],
    [30, 2, false],
    [31, 4, false],
    [0, 1, false],
    [1, 13, false],
  ])('validates day %i of month %i', (day, month, valid) => {
    expect(isBirthday({ day, month })).toBe(valid);
  });

  it('orders the team first', () => {
    const people = [
      { username: 'b', role: pulseRole(['user']) },
      { username: 'z', role: pulseRole(['owner']) },
      { username: 'a', role: pulseRole(['user', 'moderator']) },
    ];
    expect(people.sort(byRoleThenName).map((p) => p.username)).toEqual([
      'z',
      'a',
      'b',
    ]);
  });
});
