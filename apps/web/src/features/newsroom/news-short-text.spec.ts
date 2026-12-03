import { describe, expect, it } from "vitest";

import { documentPlainText, initialShortDocument } from "./news-short-text";

describe("short text document", () => {
  it("joins block texts with line breaks in the plain text", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Перший" }] },
        { type: "paragraph", content: [{ type: "text", text: "Другий" }] },
      ],
    };
    expect(documentPlainText(doc)).toBe("Перший\nДругий");
  });

  it("falls back to legacy plain text when no rich document exists", () => {
    const doc = initialShortDocument(null, "Короткий опис");
    expect(documentPlainText(doc.content)).toBe("Короткий опис");
  });

  it("uses the saved rich document when present", () => {
    const saved = initialShortDocument(
      JSON.stringify({
        schemaVersion: 1,
        profile: "NEWS",
        content: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Збережено" }] }],
        },
      }),
      "ignored",
    );
    expect(documentPlainText(saved.content)).toBe("Збережено");
  });
});
