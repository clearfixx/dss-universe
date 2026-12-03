import { describe, expect, it } from "vitest";

import type { EditorDocument } from "./document";
import { repairEditorDocument } from "./repair";
import { validateEditorDocument } from "./validation";

function news(content: unknown[]): EditorDocument {
  return {
    schemaVersion: 1,
    profile: "NEWS",
    content: { type: "doc", content } as EditorDocument["content"],
  };
}

describe("repairEditorDocument", () => {
  it("makes pasted web formatting publishable without changing the text", () => {
    const pasted = news([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Текст", marks: [{ type: "underline" }] },
          {
            type: "text",
            text: " і колір",
            marks: [
              { type: "textStyle", attrs: { color: "rgb(0, 0, 0)", fontSize: "13.3333px" } },
            ],
          },
          { type: "text", text: "" },
        ],
      },
    ]);
    const repaired = repairEditorDocument(pasted);
    expect(validateEditorDocument(repaired).valid).toBe(true);
    const paragraph = (repaired.content.content ?? [])[0] as {
      content: Array<{ text: string; marks?: unknown[] }>;
    };
    expect(paragraph.content.map((node) => node.text).join("")).toBe(
      "Текст і колір",
    );
  });

  it("keeps valid colours and sizes", () => {
    const valid = news([
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "ok",
            marks: [{ type: "textStyle", attrs: { color: "#ff8800", fontSize: "20px" } }],
          },
        ],
      },
    ]);
    expect(repairEditorDocument(valid)).toEqual(valid);
  });
});
