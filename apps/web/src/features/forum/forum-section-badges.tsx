/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-section-badges.tsx
 *
 * 🎯 Purpose:
 * «лише читання» and «для команди» marks of a forum (owner 2026-11-30).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type ForumSectionMarks = {
  allowTopics?: boolean;
  allowReplies?: boolean;
  teamOnly?: boolean;
  premoderated?: boolean;
};

export const isReadOnlySection = (section: ForumSectionMarks) =>
  section.allowTopics === false && section.allowReplies === false;

export function ForumSectionBadges({
  section,
}: {
  section: ForumSectionMarks;
}) {
  const badge =
    "inline-flex rounded border px-1.5 py-px align-middle text-[11px] font-normal whitespace-nowrap";
  return (
    <>
      {isReadOnlySection(section) ? (
        <span className={`${badge} border-white/25 text-slate-300`}>
          лише читання
        </span>
      ) : null}
      {section.premoderated ? (
        <span className={`${badge} border-sky-400/50 text-sky-300`}>
          премодерація
        </span>
      ) : null}
      {section.teamOnly ? (
        <span className={`${badge} border-amber-400/50 text-amber-300`}>
          для команди
        </span>
      ) : null}
    </>
  );
}
