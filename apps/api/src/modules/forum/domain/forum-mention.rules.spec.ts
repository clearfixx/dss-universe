/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-mention.rules.spec.ts
 *
 * 🎯 Purpose:
 * Verifies which mentions of a post notify.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { mentionedMemberIds } from './forum-mention.rules';

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mention = (n: number) => ({
  type: 'mention',
  attrs: { userId: id(n), username: 'u' + n },
});
const doc = (...content: unknown[]) => ({
  version: 1,
  content: { type: 'doc', content },
});

describe('mentionedMemberIds', () => {
  it('collects every mentioned member once', () => {
    expect(
      mentionedMemberIds(
        doc({
          type: 'paragraph',
          content: [mention(1), mention(1), mention(2)],
        }),
      ),
    ).toEqual([id(1), id(2)]);
  });

  it('ignores quotes, hidden blocks and broken IDs', () => {
    expect(
      mentionedMemberIds(
        doc(
          { type: 'blockquote', content: [mention(1)] },
          { type: 'contentGate', content: [mention(2)] },
          { type: 'mention', attrs: { userId: 'nobody' } },
        ),
      ),
    ).toEqual([]);
  });

  it('notifies at most twenty members per post', () => {
    const many = Array.from({ length: 25 }, (_, index) => mention(index + 1));
    expect(
      mentionedMemberIds(doc({ type: 'paragraph', content: many })),
    ).toHaveLength(20);
  });
});
