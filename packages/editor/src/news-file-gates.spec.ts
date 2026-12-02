/**
 * Hidden attached files are allowed in News, like forum posts (owner 2026-12).
 */
import { describe, expect, it } from "vitest";

import { validateEditorDocument } from "./validation";

const GATE_ID = "11111111-1111-4111-8111-111111111111";
const MEDIA_ID = "22222222-2222-4222-8222-222222222222";

function newsWithFile(profile: string, gateId: string | null) {
  return {
    schemaVersion: 1,
    profile,
    content: {
      type: "doc",
      content: [
        {
          type: "attachment",
          attrs: { mediaId: MEDIA_ID, label: "Звіт", gateId },
        },
      ],
    },
  };
}

describe("hidden files per profile", () => {
  it("accepts a gated attachment in NEWS", () => {
    expect(validateEditorDocument(newsWithFile("NEWS", GATE_ID)).valid).toBe(true);
  });

  it("still rejects gated attachments in profiles without file gates", () => {
    expect(validateEditorDocument(newsWithFile("COMMENT", GATE_ID)).valid).toBe(
      false,
    );
  });

  it("accepts ungated attachments in NEWS", () => {
    expect(validateEditorDocument(newsWithFile("NEWS", null)).valid).toBe(true);
  });
});
