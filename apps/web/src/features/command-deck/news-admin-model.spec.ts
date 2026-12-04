import { describe, expect, it } from "vitest";

import { newsListDate, newsRowActions } from "./news-admin-model";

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
