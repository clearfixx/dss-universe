/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-mention.rules.ts
 *
 * 🎯 Purpose:
 * Which members a post mentions.
 *
 * ⚠️ Important:
 * Quotes repeat other people's words, and hidden blocks may be closed to the
 * mentioned member, so mentions inside either never notify.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export const FORUM_MAX_MENTIONS = 20;

const SILENT_NODES = new Set(['blockquote', 'contentGate']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mentionedMemberIds(document: unknown): string[] {
  const found = new Set<string>();
  const visit = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const node = value as {
      type?: unknown;
      attrs?: { userId?: unknown };
      content?: unknown;
    };
    if (typeof node.type === 'string') {
      if (SILENT_NODES.has(node.type)) return;
      const id = node.attrs?.userId;
      if (node.type === 'mention' && typeof id === 'string' && UUID.test(id)) {
        found.add(id.toLowerCase());
      }
    }
    if (Array.isArray(node.content)) node.content.forEach(visit);
    else visit(node.content);
  };
  visit(document);
  return [...found].slice(0, FORUM_MAX_MENTIONS);
}
