import { createEmptyEditorDocument } from '@dss/editor';
import { collectResearchMentionIds } from './research-mention-ids';

describe('Research Lab publication mentions', () => {
  it('deduplicates visible mention IDs and omits gated descendants', () => {
    const document = createEmptyEditorDocument('WIKI');
    document.content.content = [
      {
        type: 'paragraph',
        content: [
          { type: 'mention', attrs: { userId: 'visible' } },
          { type: 'mention', attrs: { userId: 'visible' } },
        ],
      },
      {
        type: 'contentGate',
        content: [{ type: 'mention', attrs: { userId: 'private' } }],
      },
    ];
    expect(collectResearchMentionIds(document)).toEqual(['visible']);
  });
});
