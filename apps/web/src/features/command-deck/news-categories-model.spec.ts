import { describe, expect, it } from "vitest";

import {
  categoryFormFrom,
  categoryInputFrom,
  categoryTree,
  emptyCategoryForm,
  inheritedLimitNotices,
  newsCountLabel,
  validateCategoryForm,
  type ManagedNewsCategory,
} from "./news-categories-model";

function category(
  overrides: Partial<ManagedNewsCategory> & Pick<ManagedNewsCategory, "id">,
): ManagedNewsCategory {
  return {
    parentId: null,
    name: "Новини",
    slug: "news",
    description: null,
    icon: null,
    bannerMediaId: null,
    sortOrder: 0,
    accessMode: "PUBLIC",
    audienceKeys: [],
    allowedPostTypes: ["STANDARD", "TEXT"],
    articleCount: 0,
    childCount: 0,
    switches: {
      active: true,
      allowComments: true,
      allowIndexing: true,
      allowRating: true,
      searchable: true,
    },
    seo: {
      title: null,
      description: null,
      keywords: null,
      ogTitle: null,
      ogDescription: null,
      ogImageMediaId: null,
    },
    createdAt: "2026-12-04T00:00:00Z",
    updatedAt: "2026-12-04T00:00:00Z",
    ...overrides,
  } as ManagedNewsCategory;
}

const ctx = (categories: ManagedNewsCategory[], editingId: string | null = null) => ({
  categories,
  editingId,
});

describe("news category form", () => {
  it("validates name, slug, icon, sort order and post types before the API call", () => {
    const form = {
      ...emptyCategoryForm(null),
      name: "A",
      slug: "Bad Slug",
      icon: "Newspaper",
      sortOrder: "-1",
      postTypes: [],
    };
    const errors = validateCategoryForm(form, ctx([]));
    expect(errors.name).toBeDefined();
    expect(errors.slug).toBeDefined();
    expect(errors.icon).toBeDefined();
    expect(errors.sortOrder).toBeDefined();
    expect(errors.postTypes).toBeDefined();
  });

  it("requires at least one group when the category is restricted", () => {
    const form = {
      ...emptyCategoryForm(null),
      name: "Команда",
      slug: "team",
      restricted: true,
      audienceKeys: [],
    };
    expect(validateCategoryForm(form, ctx([])).audienceKeys).toBeDefined();
    expect(
      validateCategoryForm({ ...form, audienceKeys: ["group:team"] }, ctx([]))
        .audienceKeys,
    ).toBeUndefined();
  });

  it("allows only a top-level parent, never a category with children or itself", () => {
    const root = category({ id: "root", childCount: 1 });
    const child = category({ id: "child", parentId: "root", slug: "child" });
    const other = category({ id: "other", slug: "other" });
    const base = { ...emptyCategoryForm(null), name: "Новий", slug: "new" };

    expect(
      validateCategoryForm({ ...base, parentId: "child" }, ctx([root, child])).parentId,
    ).toBeDefined();
    expect(
      validateCategoryForm({ ...base, parentId: "root" }, ctx([root, child, other]))
        .parentId,
    ).toBeUndefined();
    expect(
      validateCategoryForm({ ...base, parentId: "root" }, ctx([root], "root")).parentId,
    ).toBeDefined();
    expect(
      validateCategoryForm({ ...base, parentId: "other" }, ctx([root, other], "root")).parentId,
    ).toBeUndefined();
  });

  it("maps a form to the API contract with the access and switch fields", () => {
    const form = {
      ...emptyCategoryForm("root"),
      name: " Огляди ",
      slug: " Reviews ",
      restricted: true,
      audienceKeys: ["group:team"],
      active: false,
      allowComments: false,
      seoTitle: "  ",
    };
    const input = categoryInputFrom(form);
    expect(input).toMatchObject({
      parentId: "root",
      name: "Огляди",
      slug: "reviews",
      accessMode: "RESTRICTED",
      audienceKeys: ["group:team"],
      switches: { active: false, allowComments: false },
      seo: { title: null },
    });
  });

  it("drops audience keys for a public category", () => {
    const input = categoryInputFrom({
      ...emptyCategoryForm(null),
      name: "Публічна",
      slug: "open",
      restricted: false,
      audienceKeys: ["group:team"],
    });
    expect(input.accessMode).toBe("PUBLIC");
    expect(input.audienceKeys).toEqual([]);
  });

  it("round-trips an existing category into the form", () => {
    const source = category({
      id: "c1",
      name: "Огляди",
      slug: "reviews",
      accessMode: "RESTRICTED",
      audienceKeys: ["group:team"],
      sortOrder: 4,
    });
    expect(categoryFormFrom(source)).toMatchObject({
      name: "Огляди",
      restricted: true,
      audienceKeys: ["group:team"],
      sortOrder: "4",
    });
  });
});

describe("news category tree and counters", () => {
  it("groups subcategories under their two-level parent", () => {
    const root = category({ id: "root" });
    const child = category({ id: "child", parentId: "root" });
    const tree = categoryTree([root, child]);
    expect(tree.roots.map(({ id }) => id)).toEqual(["root"]);
    expect(tree.childrenOf("root").map(({ id }) => id)).toEqual(["child"]);
  });

  it("labels a parent counter as shared and a subcategory counter as its own", () => {
    expect(newsCountLabel(category({ id: "p", articleCount: 5, childCount: 2 }))).toBe(
      "5 новин усього",
    );
    expect(
      newsCountLabel(category({ id: "c", parentId: "p", articleCount: 3 })),
    ).toBe("3 новин");
  });
});

describe("inherited limits", () => {
  it("explains an inactive parent without touching the child's settings", () => {
    const parent = category({
      id: "p",
      name: "Архів",
      switches: {
        active: false,
        allowComments: true,
        allowIndexing: true,
        allowRating: true,
        searchable: true,
      },
    });
    const notes = inheritedLimitNotices(
      { parentId: "p", accessMode: "PUBLIC" },
      parent,
    );
    expect(notes[0]).toContain("вимкнена");
    expect(notes).toContain("Власні налаштування категорії не змінені.");
  });

  it("explains a restricted parent over a public child", () => {
    const parent = category({ id: "p", accessMode: "RESTRICTED", audienceKeys: ["group:team"] });
    expect(
      inheritedLimitNotices({ parentId: "p", accessMode: "PUBLIC" }, parent)[0],
    ).toContain("обмежена групами");
  });

  it("returns no notice for a top-level category", () => {
    expect(inheritedLimitNotices({ parentId: null, accessMode: "PUBLIC" }, undefined)).toEqual([]);
  });

  it("reports an unavailable parent instead of hiding the problem", () => {
    expect(
      inheritedLimitNotices({ parentId: "missing", accessMode: "PUBLIC" }, undefined),
    ).toEqual(["Батьківська категорія недоступна: категорія прихована."]);
  });
});
