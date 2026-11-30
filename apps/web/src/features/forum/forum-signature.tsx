/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-signature.tsx
 *
 * 🎯 Purpose:
 * The author's signature under a post.
 *
 * ⚠️ Important:
 * Plain text only: nothing in it becomes a link or markup.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export function ForumSignature({ text }: { text?: string | null }) {
  if (!text) return null;
  return (
    <p
      aria-label="Підпис автора"
      className="border-t border-white/[0.07] pt-2 text-xs leading-5 break-words whitespace-pre-line text-slate-500"
    >
      {text}
    </p>
  );
}
