import {
  hiddenNewsCategoryIds,
  newsCategoryVisibleTo,
} from './news-category.rules';

const guest = { isAdmin: false, audienceKeys: [] };
const member = { isAdmin: false, audienceKeys: ['role:member'] };
const admin = { isAdmin: true, audienceKeys: [] };

describe('News category visibility', () => {
  it('hides a switched-off category from everyone except admins', () => {
    const hidden = {
      isActive: false,
      accessMode: 'PUBLIC' as const,
      audienceKeys: [],
    };
    expect(newsCategoryVisibleTo(hidden, guest)).toBe(false);
    expect(newsCategoryVisibleTo(hidden, member)).toBe(false);
    expect(newsCategoryVisibleTo(hidden, admin)).toBe(true);
  });

  it('shows a public category to guests', () => {
    const open = {
      isActive: true,
      accessMode: 'PUBLIC' as const,
      audienceKeys: [],
    };
    expect(newsCategoryVisibleTo(open, guest)).toBe(true);
  });

  it('restricts a category to matching audience keys', () => {
    const restricted = {
      isActive: true,
      accessMode: 'RESTRICTED' as const,
      audienceKeys: ['role:contributor'],
    };
    expect(newsCategoryVisibleTo(restricted, guest)).toBe(false);
    expect(newsCategoryVisibleTo(restricted, member)).toBe(false);
    expect(
      newsCategoryVisibleTo(restricted, {
        isAdmin: false,
        audienceKeys: ['role:contributor'],
      }),
    ).toBe(true);
    expect(newsCategoryVisibleTo(restricted, admin)).toBe(true);
  });

  it('lists the ids the viewer must not see', () => {
    const ids = hiddenNewsCategoryIds(
      [
        { id: 'open', isActive: true, accessMode: 'PUBLIC', audienceKeys: [] },
        { id: 'off', isActive: false, accessMode: 'PUBLIC', audienceKeys: [] },
        {
          id: 'staff',
          isActive: true,
          accessMode: 'RESTRICTED',
          audienceKeys: ['role:admin'],
        },
      ],
      guest,
    );
    expect(ids).toEqual(['off', 'staff']);
  });
});
