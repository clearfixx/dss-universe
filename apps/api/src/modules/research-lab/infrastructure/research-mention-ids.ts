import type { EditorDocument, EditorNode } from '@dss/editor';

/** A gated block must not announce a mention to someone who cannot open it. */
export function collectResearchMentionIds(document: EditorDocument): string[] {
  const ids = new Set<string>();
  const visit = (node: EditorNode): void => {
    if (node.type === 'contentGate') return;
    if (node.type === 'mention' && typeof node.attrs?.userId === 'string')
      ids.add(node.attrs.userId);
    node.content?.forEach(visit);
  };
  visit(document.content);
  return [...ids].sort();
}
