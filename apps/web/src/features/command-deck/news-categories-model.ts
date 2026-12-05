/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-categories-model.ts
 *
 * 🎯 Purpose:
 * Pure model of Command Deck › Новини › Категорії: the editor form, its
 * validation, the mapping to the API contract, the two-level tree and the
 * notices that explain limits inherited from a parent category.
 *
 * ⚠️ Important:
 * The server is the only authority for access and hierarchy. This model only
 * prevents invalid input early and explains inherited limits. A child keeps its
 * own settings: the parent's limits are shown, never written into the child.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type {
  ManagedNewsCategoriesQuery,
  NewsCategoryAccessMode,
  NewsCategoryInput,
  NewsPostType,
} from "@/gql/graphql";

export type ManagedNewsCategory =
  ManagedNewsCategoriesQuery["managedNewsCategories"][number];

export const NEWS_POST_TYPES: ReadonlyArray<{
  id: NewsPostType;
  label: string;
}> = [
  { id: "STANDARD" as NewsPostType, label: "Стандартна" },
  { id: "TEXT" as NewsPostType, label: "Текстова" },
  { id: "GALLERY" as NewsPostType, label: "Галерея" },
  { id: "VIDEO" as NewsPostType, label: "Відео" },
  { id: "AUDIO" as NewsPostType, label: "Аудіо" },
];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ICON_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SORT_ORDER = 10000;

export type CategoryForm = Readonly<{
  parentId: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  bannerMediaId: string | null;
  sortOrder: string;
  restricted: boolean;
  audienceKeys: readonly string[];
  postTypes: readonly NewsPostType[];
  active: boolean;
  allowComments: boolean;
  allowRating: boolean;
  allowIndexing: boolean;
  searchable: boolean;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  ogTitle: string;
  ogDescription: string;
  ogImageMediaId: string | null;
}>;

export function emptyCategoryForm(parentId: string | null): CategoryForm {
  return {
    parentId: parentId ?? "",
    name: "",
    slug: "",
    description: "",
    icon: "",
    bannerMediaId: null,
    sortOrder: "0",
    restricted: false,
    audienceKeys: [],
    postTypes: NEWS_POST_TYPES.map(({ id }) => id),
    active: true,
    allowComments: true,
    allowRating: true,
    allowIndexing: true,
    searchable: true,
    seoTitle: "",
    seoDescription: "",
    seoKeywords: "",
    ogTitle: "",
    ogDescription: "",
    ogImageMediaId: null,
  };
}

export function categoryFormFrom(
  category: ManagedNewsCategory,
): CategoryForm {
  return {
    parentId: category.parentId ?? "",
    name: category.name,
    slug: category.slug,
    description: category.description ?? "",
    icon: category.icon ?? "",
    bannerMediaId: category.bannerMediaId ?? null,
    sortOrder: String(category.sortOrder),
    restricted: category.accessMode === "RESTRICTED",
    audienceKeys: category.audienceKeys,
    postTypes: category.allowedPostTypes,
    active: category.switches.active,
    allowComments: category.switches.allowComments,
    allowRating: category.switches.allowRating,
    allowIndexing: category.switches.allowIndexing,
    searchable: category.switches.searchable,
    seoTitle: category.seo.title ?? "",
    seoDescription: category.seo.description ?? "",
    seoKeywords: category.seo.keywords ?? "",
    ogTitle: category.seo.ogTitle ?? "",
    ogDescription: category.seo.ogDescription ?? "",
    ogImageMediaId: category.seo.ogImageMediaId ?? null,
  };
}

export type CategoryFormErrors = Partial<
  Record<
    | "name"
    | "slug"
    | "parentId"
    | "description"
    | "icon"
    | "sortOrder"
    | "audienceKeys"
    | "postTypes"
    | "seoTitle"
    | "seoDescription"
    | "seoKeywords"
    | "ogTitle"
    | "ogDescription",
    string
  >
>;

/** Limits the form enforces early; the API repeats every check. */
export function validateCategoryForm(
  form: CategoryForm,
  context: {
    categories: readonly ManagedNewsCategory[];
    editingId: string | null;
  },
): CategoryFormErrors {
  const errors: CategoryFormErrors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 80)
    errors.name = "Назва має містити від 2 до 80 символів.";
  const slug = form.slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug) || slug.length > 80)
    errors.slug = "Slug: лише латиниця, цифри і дефіси.";
  if (form.description.trim().length > 500)
    errors.description = "Опис може мати до 500 символів.";
  if (form.icon && !ICON_PATTERN.test(form.icon))
    errors.icon = "Іконка має бути назвою lucide у форматі kebab-case.";
  const order = Number(form.sortOrder);
  if (!Number.isInteger(order) || order < 0 || order > MAX_SORT_ORDER)
    errors.sortOrder = `Порядок: ціле число від 0 до ${MAX_SORT_ORDER}.`;
  if (form.restricted && form.audienceKeys.length === 0)
    errors.audienceKeys = "Оберіть хоча б одну групу або роль.";
  if (form.postTypes.length === 0)
    errors.postTypes = "Оберіть хоча б один дозволений тип новин.";
  if (form.seoTitle.length > 70) errors.seoTitle = "Не більше 70 символів.";
  if (form.seoDescription.length > 180)
    errors.seoDescription = "Не більше 180 символів.";
  if (form.seoKeywords.length > 255)
    errors.seoKeywords = "Не більше 255 символів.";
  if (form.ogTitle.length > 95) errors.ogTitle = "Не більше 95 символів.";
  if (form.ogDescription.length > 200)
    errors.ogDescription = "Не більше 200 символів.";
  if (form.parentId) {
    const parent = context.categories.find(({ id }) => id === form.parentId);
    if (!parent || parent.parentId !== null)
      errors.parentId = "Батьківська категорія має бути категорією верхнього рівня.";
    else if (form.parentId === context.editingId)
      errors.parentId = "Категорія не може бути батьківською для себе.";
    else if (
      context.editingId !== null &&
      context.categories.some(
        ({ parentId }) => parentId === context.editingId,
      )
    )
      errors.parentId = "Категорія з підкатегоріями не може стати підкатегорією.";
  }
  return errors;
}

const orNull = (value: string) => value.trim() || null;

/** The API contract for one save; a hidden or restricted child keeps its own switches. */
export function categoryInputFrom(form: CategoryForm): NewsCategoryInput {
  const accessMode: NewsCategoryAccessMode = form.restricted
    ? ("RESTRICTED" as NewsCategoryAccessMode)
    : ("PUBLIC" as NewsCategoryAccessMode);
  return {
    parentId: form.parentId || null,
    name: form.name.trim(),
    slug: form.slug.trim().toLowerCase(),
    description: orNull(form.description),
    icon: orNull(form.icon),
    bannerMediaId: form.bannerMediaId,
    sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
    accessMode,
    audienceKeys: form.restricted ? [...form.audienceKeys] : [],
    allowedPostTypes: [...form.postTypes],
    switches: {
      active: form.active,
      allowComments: form.allowComments,
      allowRating: form.allowRating,
      allowIndexing: form.allowIndexing,
      searchable: form.searchable,
    },
    seo: {
      title: orNull(form.seoTitle),
      description: orNull(form.seoDescription),
      keywords: orNull(form.seoKeywords),
      ogTitle: orNull(form.ogTitle),
      ogDescription: orNull(form.ogDescription),
      ogImageMediaId: form.ogImageMediaId,
    },
  };
}

export type CategoryTree = Readonly<{
  roots: readonly ManagedNewsCategory[];
  childrenOf: (id: string) => readonly ManagedNewsCategory[];
}>;

export function categoryTree(
  categories: readonly ManagedNewsCategory[],
): CategoryTree {
  const roots = categories.filter(({ parentId }) => parentId === null);
  return {
    roots,
    childrenOf: (id) => categories.filter(({ parentId }) => parentId === id),
  };
}

/** Article count: a subcategory counts its own News; a parent shows the shared total. */
export function newsCountLabel(category: ManagedNewsCategory): string {
  const shared = category.parentId === null && category.childCount > 0;
  return `${category.articleCount} новин${shared ? " усього" : ""}`;
}

/**
 * Notices for limits a child inherits from its parent chain. The child's own
 * settings are untouched: the effective access is the AND of both policies.
 */
export function inheritedLimitNotices(
  child: Pick<ManagedNewsCategory, "parentId" | "accessMode">,
  parent: ManagedNewsCategory | undefined,
): string[] {
  if (!child.parentId) return [];
  if (!parent) return ["Батьківська категорія недоступна: категорія прихована."];
  const notes: string[] = [];
  if (!parent.switches.active)
    notes.push(
      `Батьківська категорія «${parent.name}» вимкнена: ця категорія прихована для всіх, крім адміністраторів.`,
    );
  if (parent.accessMode === "RESTRICTED")
    notes.push(
      `Батьківська категорія «${parent.name}» обмежена групами: доступ потребує відповідності і її групам.`,
    );
  if (notes.length > 0 && child.accessMode === "PUBLIC")
    notes.push("Власні налаштування категорії не змінені.");
  return notes;
}
