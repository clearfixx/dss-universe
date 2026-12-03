/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Domain
 * 📄 File: apps/api/src/modules/news/domain/rules/news-category.rules.ts
 *
 * 🎯 Purpose:
 * Pure visibility rule for News categories: who may see a category and
 * therefore its content.
 *
 * ⚠️ Important:
 * A hidden category (isActive = false) is visible to administrators only.
 * A RESTRICTED category is visible to administrators and to viewers whose
 * audience keys (role:<name> / group:<key>) intersect its own keys.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const NEWS_CATEGORY_AUDIENCE_KEY_PATTERN =
  /^(role|group):[a-z][a-z0-9_-]{0,63}$/;

export type NewsCategoryVisibilityInput = Readonly<{
  id: string;
  isActive: boolean;
  accessMode: 'PUBLIC' | 'RESTRICTED';
  audienceKeys: readonly string[];
}>;

export type NewsCategoryViewer = Readonly<{
  isAdmin: boolean;
  audienceKeys: readonly string[];
}>;

export function newsCategoryVisibleTo(
  category: Omit<NewsCategoryVisibilityInput, 'id'>,
  viewer: NewsCategoryViewer,
): boolean {
  if (viewer.isAdmin) return true;
  if (!category.isActive) return false;
  if (category.accessMode === 'PUBLIC') return true;
  return category.audienceKeys.some((key) => viewer.audienceKeys.includes(key));
}

/** Ids of the categories the viewer must not see (their content is excluded). */
export function hiddenNewsCategoryIds(
  categories: readonly NewsCategoryVisibilityInput[],
  viewer: NewsCategoryViewer,
): string[] {
  return categories
    .filter((category) => !newsCategoryVisibleTo(category, viewer))
    .map(({ id }) => id);
}
