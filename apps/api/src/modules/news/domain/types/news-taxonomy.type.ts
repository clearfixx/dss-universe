import type { NewsPostType } from './news-article.type';

export const NEWS_FIELD_TYPES = [
  'SHORT_TEXT',
  'LONG_TEXT',
  'NUMBER',
  'BOOLEAN',
  'DATETIME',
  'SELECT',
  'MULTI_SELECT',
  'URL',
  'MEDIA',
  'GALLERY',
  'FILE',
  'MEMBER',
] as const;
export type NewsFieldType = (typeof NEWS_FIELD_TYPES)[number];

export const NEWS_CATEGORY_ACCESS_MODES = ['PUBLIC', 'RESTRICTED'] as const;
export type NewsCategoryAccessMode =
  (typeof NEWS_CATEGORY_ACCESS_MODES)[number];

export type NewsCategory = {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  bannerMediaId: string | null;
  sortOrder: number;
  /** false = hidden: admins only; everyone else gets 404. */
  isActive: boolean;
  accessMode: NewsCategoryAccessMode;
  /** Subject keys (`role:<name>` or `group:<key>`) allowed when RESTRICTED. */
  audienceKeys: string[];
  allowedPostTypes: NewsPostType[];
  allowComments: boolean;
  allowRating: boolean;
  allowIndexing: boolean;
  searchable: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageMediaId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Editable fields of a News category (no identity or timestamps). */
export type NewsCategoryDraft = Omit<
  NewsCategory,
  'id' | 'createdAt' | 'updatedAt'
>;

/** A category with its News counter: own for children, shared for parents. */
export type ManagedNewsCategory = NewsCategory & {
  articleCount: number;
  childCount: number;
};

export type NewsTag = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
};

export type NewsFieldDefinition = {
  id: string;
  categoryId: string | null;
  postType: NewsPostType | null;
  key: string;
  label: string;
  type: NewsFieldType;
  required: boolean;
  showInShort: boolean;
  showInFull: boolean;
  includeInSearch: boolean;
  filterable: boolean;
  options: unknown;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateNewsCategory = NewsCategoryDraft & { actorId: string };
export type UpdateNewsCategory = NewsCategoryDraft & {
  id: string;
  actorId: string;
};
export type CreateNewsTag = Pick<NewsTag, 'name' | 'slug'> & {
  actorId: string;
};
export type CreateNewsFieldDefinition = Omit<
  NewsFieldDefinition,
  'id' | 'createdAt' | 'updatedAt'
> & { actorId: string };
