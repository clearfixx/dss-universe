/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-community-pulse.tsx
 *
 * 🎯 Purpose:
 * The members block under the forum front page (owner mockup 2026-11-30):
 * who is online with role colours, the newest member, the online record and
 * today's birthdays.
 *
 * ⚠️ Important:
 * The API decides who may be named; this block only presents what arrived.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";

import type { CommunityPulseQuery } from "@/gql/graphql";

import { forumCount, forumPlural } from "./forum-format";

type Pulse = CommunityPulseQuery["communityPulse"];
type Person = Pulse["online"][number];

const COLORS: Record<Person["role"], string> = {
  ADMIN: "text-violet-300",
  MODERATOR: "text-amber-300",
  CONTRIBUTOR: "text-sky-300",
  MEMBER: "text-slate-300",
};
const LEGEND = [
  ["ADMIN", "адміністратори"],
  ["MODERATOR", "модератори"],
  ["CONTRIBUTOR", "contributor"],
] as const;

const MEMBERS = ["учасник", "учасники", "учасників"] as const;
const GUESTS = ["гість", "гості", "гостей"] as const;

const day = new Intl.DateTimeFormat("uk-UA", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Kyiv",
});

function Name({ person }: { person: Person }) {
  return (
    <Link
      href={`/profile/${person.username}`}
      className={`${COLORS[person.role]} hover:underline`}
    >
      {person.displayName || person.username}
    </Link>
  );
}

function Names({ people }: { people: readonly Person[] }) {
  return people.map((person, index) => (
    <span key={person.id}>
      <Name person={person} />
      {index < people.length - 1 ? ", " : null}
    </span>
  ));
}

/** "та ще 305 учасників і 972 гостей", for everyone not named. */
export function unnamedSummary(
  members: number,
  guests: number,
  named: number,
): string {
  const rest = Math.max(0, members - named);
  const parts = [
    rest ? `${forumCount(rest)} ${forumPlural(rest, MEMBERS)}` : null,
    guests ? `${forumCount(guests)} ${forumPlural(guests, GUESTS)}` : null,
  ].filter(Boolean);
  if (!parts.length) return "";
  return `${named ? "та ще " : ""}${parts.join(" і ")}`;
}

export function ForumCommunityPulse({ pulse }: { pulse: Pulse }) {
  const rest = unnamedSummary(
    pulse.onlineMembers,
    pulse.onlineGuests,
    pulse.online.length,
  );
  return (
    <section
      aria-labelledby="community-pulse-title"
      className="rounded-xl border border-white/[0.07] bg-card p-4"
    >
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <div className="min-w-0 flex-1 basis-80 space-y-2">
          <h2 id="community-pulse-title" className="font-semibold text-white">
            Зараз на форумі — {forumCount(pulse.totalOnline)}
          </h2>
          <p className="text-sm leading-6 text-slate-400">
            {pulse.online.length ? <Names people={pulse.online} /> : null}
            {rest ? ` ${rest}` : null}
            {!pulse.online.length && !rest ? "Зараз нікого немає." : null}
          </p>
          <ul
            aria-label="Кольори ролей"
            className="flex flex-wrap gap-x-4 text-xs"
          >
            {LEGEND.map(([role, label]) => (
              <li key={role} className={COLORS[role]}>
                <span aria-hidden="true">● </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <dl className="space-y-1 text-sm text-slate-400 sm:text-right">
          {pulse.record ? (
            <div>
              <dt className="inline">Рекорд онлайну: </dt>
              <dd className="inline">
                <strong className="text-white">
                  {forumCount(pulse.record.count)}
                </strong>{" "}
                · {day.format(new Date(pulse.record.reachedAt as string))}
              </dd>
            </div>
          ) : null}
          {pulse.newestMember ? (
            <div>
              <dt className="inline">Новий учасник: </dt>
              <dd className="inline">
                <Name person={pulse.newestMember} />
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
      <div className="mt-3 border-t border-white/[0.07] pt-3 text-sm text-slate-400">
        <h3 className="font-semibold text-white">Іменинники</h3>
        <p className="mt-1 leading-6">
          {pulse.birthdays.length ? (
            <>
              <span aria-hidden="true">🎂 </span>
              <Names people={pulse.birthdays} />
            </>
          ) : (
            "Сьогодні день народження не відмічає ніхто."
          )}
        </p>
      </div>
    </section>
  );
}
