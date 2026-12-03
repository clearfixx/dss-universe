/**
 * News spoilers are click-to-reveal blocks; other profiles do not offer them.
 */
import { describe, expect, it } from "vitest";

import { validateEditorDocument } from "./validation";

function withSpoiler(profile: string, summary: string) {
  return {
    schemaVersion: 1,
    profile,
    content: {
      type: "doc",
      content: [
        {
          type: "spoiler",
          attrs: { summary },
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Текст" }] },
          ],
        },
      ],
    },
  };
}

describe("News spoiler block", () => {
  it("accepts a titled spoiler in News", () => {
    expect(validateEditorDocument(withSpoiler("NEWS", "Деталі")).valid).toBe(
      true,
    );
  });

  it("rejects a spoiler without a title", () => {
    expect(validateEditorDocument(withSpoiler("NEWS", "")).valid).toBe(false);
  });

  it("is not offered to other profiles", () => {
    expect(validateEditorDocument(withSpoiler("WIKI", "Деталі")).valid).toBe(
      false,
    );
  });
});
