/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/quick-settings-model.ts
 *
 * 🎯 Purpose:
 * Quick settings of one category or forum from the forum pages: reading its
 * name, description and neighbours, and planning the save.
 *
 * ⚠️ Important:
 * The save is planned over freshly read settings, so every other field keeps
 * its current value. Only changed sections are written; access matrices are
 * never touched.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumCategoryInput, SaveForumSettingsInput } from "@/gql/graphql";

import { toForumDraft, type ForumDraft } from "./community-hub-admin-model";

export type QuickTarget = Readonly<{ kind: "category" | "forum"; id: string }>;

export type QuickSettings = Readonly<{
  title: string;
  description: string;
  /** The section and its neighbours, in their current order. */
  siblings: ReadonlyArray<{ id: string; title: string }>;
}>;

export type QuickChange = Readonly<{
  title: string;
  description: string;
  /** Sibling ids in the wanted order. */
  order: readonly string[];
}>;

type CategoryRow = Omit<ForumCategoryInput, "audienceKeys"> & {
  id: string;
  audienceKeys?: readonly string[] | null;
};
type ForumRow = ForumDraft;

export type QuickSource = Readonly<{
  forumCategories: ReadonlyArray<
    CategoryRow & {
      forums: ReadonlyArray<ForumRow & { subforums: readonly ForumRow[] }>;
    }
  >;
}>;

function locate(source: QuickSource, target: QuickTarget) {
  if (target.kind === "category") {
    const item = source.forumCategories.find(({ id }) => id === target.id);
    return item
      ? { kind: "category" as const, item, siblings: source.forumCategories }
      : null;
  }
  for (const category of source.forumCategories) {
    for (const forum of category.forums) {
      if (forum.id === target.id) {
        return {
          kind: "forum" as const,
          item: forum,
          siblings: category.forums,
        };
      }
      const sub = forum.subforums.find(({ id }) => id === target.id);
      if (sub) {
        return { kind: "forum" as const, item: sub, siblings: forum.subforums };
      }
    }
  }
  return null;
}

export function readQuickSettings(
  source: QuickSource,
  target: QuickTarget,
): QuickSettings | null {
  const found = locate(source, target);
  return found
    ? {
        title: found.item.title,
        description: found.item.description ?? "",
        siblings: found.siblings.map(({ id, title }) => ({ id, title })),
      }
    : null;
}

const categoryInput = (row: CategoryRow): ForumCategoryInput => ({
  slug: row.slug,
  title: row.title,
  description: row.description,
  position: row.position,
  active: row.active,
  visibility: row.visibility,
  audienceKeys: [...(row.audienceKeys ?? [])],
});

/**
 * The batch to save, or null when the neighbours changed meanwhile and the
 * wanted order no longer describes them.
 */
export type QuickPlan = {
  categories: NonNullable<SaveForumSettingsInput["categories"]>;
  forums: NonNullable<SaveForumSettingsInput["forums"]>;
};

export function planQuickSave(
  source: QuickSource,
  target: QuickTarget,
  change: QuickChange,
): QuickPlan | null {
  const found = locate(source, target);
  if (!found) return null;
  const current = found.siblings.map(({ id }) => id);
  if (
    change.order.length !== current.length ||
    new Set(change.order).size !== current.length ||
    !current.every((id) => change.order.includes(id))
  ) {
    return null;
  }
  const reordered = change.order.some((id, index) => id !== current[index]);
  const title = change.title.trim();
  const description = change.description.trim() || null;
  const changes = found.siblings.flatMap((row) => {
    const edited = row.id === target.id;
    const position = reordered ? change.order.indexOf(row.id) : row.position;
    const renamed =
      edited &&
      (title !== row.title || description !== (row.description ?? null));
    return renamed || position !== row.position
      ? [{ row, position, ...(edited ? { title, description } : {}) }]
      : [];
  });
  const patch = ({
    title,
    description,
    position,
  }: (typeof changes)[number]) => ({
    position,
    ...(title === undefined ? {} : { title, description }),
  });
  return {
    categories:
      found.kind === "category"
        ? changes.map((entry) => ({
            id: entry.row.id,
            resetAccess: false,
            input: {
              ...categoryInput(entry.row as CategoryRow),
              ...patch(entry),
            },
          }))
        : [],
    forums:
      found.kind === "forum"
        ? changes.map((entry) => {
            const { id, ...input } = toForumDraft(entry.row as ForumRow);
            return {
              id,
              resetAccess: false,
              input: { ...input, ...patch(entry) },
            };
          })
        : [],
  };
}
