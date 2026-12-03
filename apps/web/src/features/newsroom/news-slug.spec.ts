import { describe, expect, it } from "vitest";

import { slugifyNewsTitle } from "./news-slug";

describe("slugifyNewsTitle", () => {
  it("transliterates Ukrainian titles into the API slug format", () => {
    expect(slugifyNewsTitle("Нова Їжа у Києві!")).toBe("nova-yizha-u-kyyevi");
  });

  it("collapses punctuation and trims hyphens", () => {
    expect(slugifyNewsTitle("  --Hello,   World!!  ")).toBe("hello-world");
  });

  it("returns an empty slug when nothing usable remains", () => {
    expect(slugifyNewsTitle("!!! ???")).toBe("");
  });

  it("never exceeds the length limit or ends with a hyphen", () => {
    const slug = slugifyNewsTitle(`${"слово ".repeat(40)}`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
    expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});
