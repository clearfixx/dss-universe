/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition Tests
 * 📄 File: apps/api/src/composition/news-delivery/infrastructure/news-category-scope.spec.ts
 *
 * 🎯 Purpose:
 * Pins that the composition scope adapter delegates to the News category rule
 * with the caller's snapshot and viewer. The rule itself is tested in the News
 * module (news-category-visibility.service.spec.ts).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Prisma } from '@prisma/client';
import { NewsCategoryScope } from './news-category-scope';

describe('NewsCategoryScope', () => {
  const tx = {} as Prisma.TransactionClient;
  const facts = [
    { id: 'open', isActive: true, accessMode: 'PUBLIC', audienceKeys: [] },
    {
      id: 'staff',
      isActive: true,
      accessMode: 'RESTRICTED',
      audienceKeys: ['role:moderator'],
    },
  ];

  function harness(groups: string[], roles: string[] = []) {
    const categories = {
      categoryVisibilityFacts: jest.fn().mockResolvedValue(facts),
    };
    const access = {
      audience: jest.fn().mockResolvedValue({ groups }),
    };
    const subjects = {
      getAccessProfileByUserId: jest
        .fn()
        .mockResolvedValue({ roles, permissions: [] }),
    };
    const scope = new NewsCategoryScope(
      categories as never,
      access as never,
      subjects,
    );
    return { scope, categories, access, subjects };
  }

  it('reads the facts in the caller snapshot and applies the News rule for the viewer', async () => {
    const h = harness([]);
    await expect(h.scope.hiddenCategoryIds(tx, 'viewer')).resolves.toEqual([
      'staff',
    ]);
    expect(h.categories.categoryVisibilityFacts).toHaveBeenCalledWith(tx);
    expect(h.access.audience).toHaveBeenCalledWith('viewer', expect.any(Date));
  });

  it('shows a restricted category to an audience member', async () => {
    const h = harness(['role:moderator']);
    await expect(h.scope.hiddenCategoryIds(tx, 'viewer')).resolves.toEqual([]);
  });

  it('shows everything to an administrator, not to a delegated permission holder', async () => {
    expect(
      await harness([], ['admin']).scope.hiddenCategoryIds(tx, 'admin'),
    ).toEqual([]);
    expect(
      await harness([], ['editor']).scope.hiddenCategoryIds(tx, 'editor'),
    ).toEqual(['staff']);
  });

  it('skips viewer lookups when every category is open', async () => {
    const h = harness([]);
    h.categories.categoryVisibilityFacts.mockResolvedValue([facts[0]]);
    await expect(h.scope.hiddenCategoryIds(tx, 'viewer')).resolves.toEqual([]);
    expect(h.access.audience).not.toHaveBeenCalled();
  });
});
