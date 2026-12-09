/**
 * Deterministic presence model shared by the "Хто онлайн" widget and the full-width "Пульс спільноти" block.
 * One snapshot feeds both, so a future production integration needs a single query or subscription for both
 * widgets instead of two. Everything here is a fixture: nothing is requested, nothing is real.
 */
import type { AvatarGroupMember } from "@/components/ui/avatar-group";

export type PresenceKind = "default" | "empty" | "members-only" | "guests-only";

export type PresenceGroup = "commander" | "guardian" | "contributor" | "member";

export type PresencePerson = Readonly<{ id: string; name: string; group: PresenceGroup }>;

export type PresenceSnapshot = Readonly<{
  members: number;
  guests: number;
  total: number;
  /** Share of registered users and of guests in percent; both 0 when nobody is online. */
  memberPercent: number;
  guestPercent: number;
  /** One entry per online user, so the shared AvatarGroup derives its +N from real data. */
  avatars: readonly AvatarGroupMember[];
  /** Short demonstration list for the "see everyone" views. */
  listed: readonly PresencePerson[];
}>;

export const PRESENCE_GROUP_LABEL: Readonly<Record<PresenceGroup, string>> = {
  commander: "Commander",
  guardian: "Guardian",
  contributor: "Contributor",
  member: "Member",
};

const BASE_PEOPLE: readonly PresencePerson[] = [
  { id: "p1", name: "DSS Admin", group: "commander" },
  { id: "p2", name: "Alex Morgan", group: "guardian" },
  { id: "p3", name: "Marina K.", group: "contributor" },
  { id: "p4", name: "Daniel Frost", group: "member" },
  { id: "p5", name: "Олена Коваль", group: "contributor" },
  { id: "p6", name: "Ігор Шевчук", group: "member" },
  { id: "p7", name: "Марта Бойко", group: "member" },
  { id: "p8", name: "Андрій Мельник", group: "member" },
];

const COUNTS: Readonly<Record<PresenceKind, { members: number; guests: number }>> = {
  default: { members: 123, guests: 234 },
  empty: { members: 0, guests: 0 },
  "members-only": { members: 123, guests: 0 },
  "guests-only": { members: 0, guests: 234 },
};

export function presenceFor(kind: PresenceKind): PresenceSnapshot {
  const { members, guests } = COUNTS[kind];
  const total = members + guests;
  const memberPercent = total ? (members / total) * 100 : 0;
  const avatars: AvatarGroupMember[] = Array.from({ length: members }, (_, index) => {
    const person = BASE_PEOPLE[index];
    return { id: person?.id ?? `u${index + 1}`, name: person?.name ?? `Користувач ${index + 1}` };
  });
  return {
    members,
    guests,
    total,
    memberPercent,
    guestPercent: total ? 100 - memberPercent : 0,
    avatars,
    listed: BASE_PEOPLE.slice(0, Math.min(members, BASE_PEOPLE.length)),
  };
}

/** Uk-UA percent with one decimal: 34,5%. */
export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace(".", ",")}%`;
}

/** Uk-UA grouped integer: 12 840. */
export function formatCount(value: number): string {
  return value.toLocaleString("uk-UA");
}

/** Text equivalent of the two-segment bar and the counters. */
export function presenceSummary(snapshot: PresenceSnapshot): string {
  if (snapshot.total === 0) return "Зараз у спільноті нікого немає онлайн.";
  return `Онлайн ${formatCount(snapshot.total)}: користувачі ${formatCount(snapshot.members)} (${formatPercent(snapshot.memberPercent)}), гості ${formatCount(snapshot.guests)} (${formatPercent(snapshot.guestPercent)}).`;
}
