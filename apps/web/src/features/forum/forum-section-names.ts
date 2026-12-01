/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-section-names.ts
 *
 * 🎯 Purpose:
 * Section names and filter options of the category tree the viewer sees.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
type Section = { id: string; title: string };

export function forumSectionNames(
  categories: ReadonlyArray<{
    forums: ReadonlyArray<Section & { subforums: readonly Section[] }>;
  }>,
) {
  const names: Record<string, string> = {};
  const options: Array<{ id: string; label: string }> = [];
  for (const category of categories) {
    for (const forum of category.forums) {
      names[forum.id] = forum.title;
      options.push({ id: forum.id, label: forum.title });
      for (const sub of forum.subforums) {
        names[sub.id] = sub.title;
        options.push({ id: sub.id, label: `${forum.title} › ${sub.title}` });
      }
    }
  }
  return { names, options };
}
