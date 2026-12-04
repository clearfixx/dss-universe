/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Domain Tests
 * 📄 File: apps/api/src/modules/news/domain/rules/news-category.effective-access.spec.ts
 *
 * 🎯 Purpose:
 * Effective category access over the two-level hierarchy: a child is limited by
 * its parent chain (AND of every policy), an inactive parent hides its children,
 * reactivation restores them, and only administrative roles bypass the limits.
 *
 * ⚠️ Important:
 * Pure domain rule. Physical child settings are never rewritten.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  hiddenNewsCategoryIds,
  newsCategoryViewerOf,
  type NewsCategoryVisibilityInput,
} from './news-category.rules';

const GUEST = newsCategoryViewerOf({ roles: [], audienceGroups: [] });
const member = (...groups: string[]) =>
  newsCategoryViewerOf({ roles: [], audienceGroups: groups });
const ADMIN = newsCategoryViewerOf({ roles: ['admin'], audienceGroups: [] });
const OWNER = newsCategoryViewerOf({ roles: ['Owner'], audienceGroups: [] });
// A delegated permission (news.taxonomy.manage) is not a role: it grants no bypass.
const DELEGATE = newsCategoryViewerOf({
  roles: ['editor'],
  audienceGroups: [],
});

const category = (
  id: string,
  overrides: Partial<NewsCategoryVisibilityInput> = {},
): NewsCategoryVisibilityInput => ({
  id,
  parentId: null,
  isActive: true,
  accessMode: 'PUBLIC',
  audienceKeys: [],
  ...overrides,
});
const restricted = (...keys: string[]) => ({
  accessMode: 'RESTRICTED' as const,
  audienceKeys: keys,
});

describe('effective News category access', () => {
  it('limits a public child of a public parent by nothing', () => {
    const cats = [category('p'), category('c', { parentId: 'p' })];
    expect(hiddenNewsCategoryIds(cats, GUEST)).toEqual([]);
  });

  it('public parent + restricted child: the child is restricted, the parent is not', () => {
    const cats = [
      category('p'),
      category('c', { parentId: 'p', ...restricted('group:g1') }),
    ];
    expect(hiddenNewsCategoryIds(cats, GUEST)).toEqual(['c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g1'))).toEqual([]);
  });

  it('restricted parent + public child: the child becomes restricted too', () => {
    const cats = [
      category('p', restricted('group:g1')),
      category('c', { parentId: 'p' }),
    ];
    expect(hiddenNewsCategoryIds(cats, GUEST)).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g2'))).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g1'))).toEqual([]);
  });

  it('restricted parent + restricted child with different groups requires both (AND)', () => {
    const cats = [
      category('p', restricted('group:g1')),
      category('c', { parentId: 'p', ...restricted('group:g2') }),
    ];
    expect(hiddenNewsCategoryIds(cats, member('group:g1'))).toEqual(['c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g2'))).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g1', 'group:g2'))).toEqual(
      [],
    );
  });

  it('an inactive parent hides an active child from non-administrators', () => {
    const cats = [
      category('p', { isActive: false }),
      category('c', { parentId: 'p' }),
    ];
    expect(hiddenNewsCategoryIds(cats, GUEST)).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(cats, member('group:g1'))).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(cats, DELEGATE)).toEqual(['p', 'c']);
  });

  it('reactivating the parent restores the child without any change to the child', () => {
    const child = category('c', { parentId: 'p' });
    const inactive = [category('p', { isActive: false }), child];
    const active = [category('p'), child];
    expect(hiddenNewsCategoryIds(inactive, GUEST)).toEqual(['p', 'c']);
    expect(hiddenNewsCategoryIds(active, GUEST)).toEqual([]);
    expect(child).toEqual(category('c', { parentId: 'p' }));
  });

  it('administrators and owners see every category, including inactive and restricted chains', () => {
    const cats = [
      category('p', { isActive: false, ...restricted('group:g1') }),
      category('c', { parentId: 'p', ...restricted('group:g2') }),
    ];
    expect(hiddenNewsCategoryIds(cats, ADMIN)).toEqual([]);
    expect(hiddenNewsCategoryIds(cats, OWNER)).toEqual([]);
  });

  it('a delegated taxonomy role gives no bypass over a hidden child', () => {
    const cats = [
      category('p', restricted('group:g1')),
      category('c', { parentId: 'p' }),
    ];
    expect(hiddenNewsCategoryIds(cats, DELEGATE)).toEqual(['p', 'c']);
  });

  it('fails closed on a missing parent or a parent cycle', () => {
    const missing = [category('c', { parentId: 'gone' })];
    expect(hiddenNewsCategoryIds(missing, GUEST)).toEqual(['c']);
    const cycle = [
      category('a', { parentId: 'b' }),
      category('b', { parentId: 'a' }),
    ];
    expect(hiddenNewsCategoryIds(cycle, GUEST)).toEqual(['a', 'b']);
  });
});
