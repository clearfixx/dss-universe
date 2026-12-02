/**
 * News text colour and font size are validated marks, not free-form styling.
 */
import { describe, expect, it } from "vitest";

import { validateEditorDocument } from "./validation";

function styled(profile: string, attrs: Record<string, unknown>) {
  return {
    schemaVersion: 1,
    profile,
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Текст",
              marks: [{ type: "textStyle", attrs }],
            },
          ],
        },
      ],
    },
  };
}

describe("News text styling marks", () => {
  it("accepts a hex colour and an offered font size", () => {
    expect(
      validateEditorDocument(
        styled("NEWS", { color: "#ff8800", fontSize: "20px" }),
      ).valid,
    ).toBe(true);
  });

  it("rejects colours that are not six-digit hex", () => {
    expect(
      validateEditorDocument(styled("NEWS", { color: "red;x" })).valid,
    ).toBe(false);
  });

  it("rejects font sizes outside the offered list", () => {
    expect(
      validateEditorDocument(styled("NEWS", { fontSize: "99px" })).valid,
    ).toBe(false);
  });

  it("does not allow text styling in profiles without it", () => {
    expect(
      validateEditorDocument(styled("WIKI", { fontSize: "20px" })).valid,
    ).toBe(false);
  });
});
