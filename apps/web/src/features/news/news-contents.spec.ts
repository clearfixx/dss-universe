import { describe, expect, it } from "vitest";

import { contentsLinks, documentHeadings } from "./news-contents";

const doc = JSON.stringify({
  content: {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Вступ" }] },
      { type: "paragraph", content: [{ type: "text", text: "текст" }] },
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Деталі" }] },
    ],
  },
});

describe("News contents", () => {
  it("lists level-2 and level-3 headings when the author made no entries", () => {
    expect(documentHeadings(doc).map((h) => h.title)).toEqual(["Вступ", "Деталі"]);
    expect(contentsLinks(undefined, doc).map((l) => l.anchor)).toEqual([
      "section-вступ",
      "section-деталі",
    ]);
  });

  it("uses the author's titles, linked to the headings they point at", () => {
    const links = contentsLinks([{ title: "Початок", target: "Вступ" }], doc);
    expect(links).toEqual([{ title: "Початок", anchor: "section-вступ" }]);
  });

  it("survives a damaged document", () => {
    expect(contentsLinks(undefined, "{")).toEqual([]);
  });
});
