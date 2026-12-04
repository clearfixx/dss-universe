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
  /** Parent category id; a child inherits the visibility limits of its parent chain. */
  parentId?: string | null;
  isActive: boolean;
  accessMode: 'PUBLIC' | 'RESTRICTED';
  audienceKeys: readonly string[];
}>;

export type NewsCategoryViewer = Readonly<{
  isAdmin: boolean;
  audienceKeys: readonly string[];
}>;

/**
 * Roles that see switched-off and restricted categories. The approved model grants
 * this by administrative role only: a delegated permission such as
 * news.taxonomy.manage manages categories but does not read hidden content.
 */
export const NEWS_CATEGORY_ADMIN_ROLES: readonly string[] = ['admin', 'owner'];

/** The one viewer context for category rules: roles and audience groups of the viewer. */
export function newsCategoryViewerOf(input: {
  roles: readonly string[];
  audienceGroups: readonly string[];
}): NewsCategoryViewer {
  return {
    isAdmin: input.roles.some((role) =>
      NEWS_CATEGORY_ADMIN_ROLES.includes(role.toLowerCase()),
    ),
    audienceKeys: [...input.audienceGroups],
  };
}

/** Guests hold no audience and no administrative role. */
export const NEWS_CATEGORY_GUEST_VIEWER: NewsCategoryViewer = Object.freeze({
  isAdmin: false,
  audienceKeys: Object.freeze([]),
});

/**
 * The access facts a viewer context needs. Satisfied structurally by the
 * authorization ports, so the domain does not import the Auth module.
 */
export type NewsCategoryAccessFacts = Readonly<{
  audience(
    subjectId: string,
    at: Date,
  ): Promise<Readonly<{ groups: readonly string[] }> | null>;
  getAccessProfileByUserId(
    subjectId: string,
  ): Promise<Readonly<{ roles: readonly string[] }>>;
}>;

/** Builds the viewer context for a subject (guests when absent). */
export async function newsCategoryViewerFor(
  access: NewsCategoryAccessFacts,
  viewerId?: string,
): Promise<NewsCategoryViewer> {
  if (!viewerId) return NEWS_CATEGORY_GUEST_VIEWER;
  const [audience, profile] = await Promise.all([
    access.audience(viewerId, new Date()),
    access.getAccessProfileByUserId(viewerId),
  ]);
  return newsCategoryViewerOf({
    roles: profile.roles,
    audienceGroups: audience?.groups ?? [],
  });
}

/**
 * The one News category access decision for a viewer: the ids hidden from them,
 * over category facts the caller has read (in its own snapshot when needed).
 */
export async function hiddenNewsCategoriesFor(
  categories: readonly NewsCategoryVisibilityInput[],
  access: NewsCategoryAccessFacts,
  viewerId?: string,
): Promise<string[]> {
  if (allNewsCategoriesOpen(categories)) return [];
  return hiddenNewsCategoryIds(
    categories,
    await newsCategoryViewerFor(access, viewerId),
  );
}

/** True when every category is active and public, so no viewer lookup can change the result. */
export function allNewsCategoriesOpen(
  categories: readonly NewsCategoryVisibilityInput[],
): boolean {
  return categories.every(
    ({ isActive, accessMode }) => isActive && accessMode === 'PUBLIC',
  );
}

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
/**
 * A category is visible only when it and every ancestor are visible to the viewer.
 * A missing ancestor or a cycle fails closed.
 */
function visibleThroughChain(
  id: string,
  byId: ReadonlyMap<string, NewsCategoryVisibilityInput>,
  viewer: NewsCategoryViewer,
  path: Set<string> = new Set(),
): boolean {
  if (path.has(id)) return false;
  path.add(id);
  const category = byId.get(id);
  if (!category || !newsCategoryVisibleTo(category, viewer)) return false;
  if (!category.parentId) return true;
  return visibleThroughChain(category.parentId, byId, viewer, path);
}

/** Ids of the categories hidden from the viewer, including children of hidden parents. */
export function hiddenNewsCategoryIds(
  categories: readonly NewsCategoryVisibilityInput[],
  viewer: NewsCategoryViewer,
): string[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return categories
    .filter(({ id }) => !visibleThroughChain(id, byId, viewer))
    .map(({ id }) => id);
}
