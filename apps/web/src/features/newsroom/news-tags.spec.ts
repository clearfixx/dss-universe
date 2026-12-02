import { describe, expect, it } from "vitest";

import { NEWS_TAG_LIMIT, parseTagInput, suggestNewsTags } from "./news-tags";

describe("parseTagInput", () => {
  it("trims, drops blanks and merges case-insensitive duplicates", () => {
    expect(parseTagInput(" Політика , , політика,  Економіка ")).toEqual([
      "Політика",
      "Економіка",
    ]);
  });

  it("never returns more than the API limit", () => {
    const many = Array.from({ length: 20 }, (_, index) => `tag${index}`).join(
      ",",
    );
    expect(parseTagInput(many)).toHaveLength(NEWS_TAG_LIMIT);
  });
});

describe("suggestNewsTags", () => {
  it("ranks frequent meaningful words and skips stop words", () => {
    const tags = suggestNewsTags(
      "Станція станція станція оновила ця станція обладнання обладнання",
    );
    expect(tags[0]).toBe("станція");
    expect(tags).toContain("обладнання");
    expect(tags).not.toContain("ця");
  });

  it("returns nothing for text without candidates", () => {
    expect(suggestNewsTags("a b cd")).toEqual([]);
  });
});
