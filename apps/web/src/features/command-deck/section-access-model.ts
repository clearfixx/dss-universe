/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/section-access-model.ts
 *
 * 🎯 Purpose:
 * "Who sees the forum" as one of four levels over the section role matrix
 * (owner 2026-11-30).
 *
 * ⚠️ Important:
 * Rows that keep seeing the section keep their rights. A role that is let in
 * again gets the platform default: guests read, members also write. The API
 * normalizes the matrix and keeps administrators complete.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumAccessRole, ForumAccessRowInput } from "@/gql/graphql";

export const AUDIENCE_LEVELS = [
  { id: "GUEST", label: "Усі, разом із гостями" },
  { id: "MEMBER", label: "Учасники та вище" },
  { id: "CONTRIBUTOR", label: "Contributor та вище" },
  { id: "MODERATOR", label: "Лише команда" },
] as const;
export type AudienceLevel = (typeof AUDIENCE_LEVELS)[number]["id"];

const RANK: Record<ForumAccessRole, number> = {
  GUEST: 0,
  MEMBER: 1,
  CONTRIBUTOR: 2,
  MODERATOR: 3,
  ADMIN: 4,
};

/** The lowest role that sees the section. */
export function audienceLevel(
  rows: readonly ForumAccessRowInput[],
): AudienceLevel {
  return (
    AUDIENCE_LEVELS.find(({ id }) =>
      rows.some((row) => row.role === id && row.view),
    )?.id ?? "MODERATOR"
  );
}

export function withAudience(
  rows: readonly ForumAccessRowInput[],
  level: AudienceLevel,
): ForumAccessRowInput[] {
  return rows.map(
    ({
      role,
      view,
      read,
      createTopics,
      reply,
      editOwn,
      deleteOwn,
      moderate,
    }) => {
      const sees = RANK[role] >= RANK[level];
      const writes = sees && role !== "GUEST";
      if (sees && view) {
        return {
          role,
          view,
          read,
          createTopics,
          reply,
          editOwn,
          deleteOwn,
          moderate,
        };
      }
      return {
        role,
        view: sees,
        read: sees,
        createTopics: writes,
        reply: writes,
        editOwn: writes,
        deleteOwn: false,
        moderate: false,
      };
    },
  );
}
