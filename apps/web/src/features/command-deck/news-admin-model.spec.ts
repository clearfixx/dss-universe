import { describe, expect, it } from "vitest";

import { newsListDate, newsRowActions, resolveNewsPage } from "./news-admin-model";

describe("news admin row actions", () => {
  it("offers take-down only for published articles", () => {
    expect(newsRowActions("PUBLISHED").unpublish).toBe(true);
    expect(newsRowActions("DRAFT").unpublish).toBe(false);
    expect(newsRowActions("IN_REVIEW").unpublish).toBe(false);
  });

  it("offers archive and author change for every article except archived ones", () => {
    expect(newsRowActions("PUBLISHED")).toEqual({ unpublish: true, archive: true, changeAuthor: true });
    expect(newsRowActions("ARCHIVED")).toEqual({ unpublish: false, archive: false, changeAuthor: false });
  });
});

describe("news list date", () => {
  it("prefers the display date, then the publication date, then creation", () => {
    expect(
      newsListDate({ displayPublishedAt: "2026-01-03", publishedAt: "2026-01-02", createdAt: "2026-01-01" }),
    ).toBe("2026-01-03");
    expect(
      newsListDate({ displayPublishedAt: null, publishedAt: "2026-01-02", createdAt: "2026-01-01" }),
    ).toBe("2026-01-02");
    expect(
      newsListDate({ displayPublishedAt: null, publishedAt: null, createdAt: "2026-01-01" }),
    ).toBe("2026-01-01");
  });
});

describe("news page resolution", () => {
  it("serves the first page for a missing or invalid value", () => {
    expect(resolveNewsPage(undefined, 3)).toEqual({ page: 1, redirectTo: null });
    expect(resolveNewsPage("abc", 3)).toEqual({ page: 1, redirectTo: null });
    expect(resolveNewsPage("0", 3)).toEqual({ page: 1, redirectTo: null });
    expect(resolveNewsPage("-4", 3)).toEqual({ page: 1, redirectTo: null });
  });

  it("serves the first and the last page as they are", () => {
    expect(resolveNewsPage("1", 3)).toEqual({ page: 1, redirectTo: null });
    expect(resolveNewsPage("3", 3)).toEqual({ page: 3, redirectTo: null });
  });

  it("redirects a page past the end to the last page", () => {
    expect(resolveNewsPage("9", 3)).toEqual({ page: 3, redirectTo: 3 });
  });

  it("keeps an empty list on page 1 without redirecting", () => {
    expect(resolveNewsPage("2", 0)).toEqual({ page: 1, redirectTo: null });
    expect(resolveNewsPage(undefined, 0)).toEqual({ page: 1, redirectTo: null });
  });
});
