/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-post-files.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the attached files block for members and guests.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ForumDocument } from "./forum-document";
import { ForumPostFiles } from "./forum-post-files";

const file = {
  mediaId: "m1",
  filename: "README.md",
  mimeType: "text/markdown",
  extension: "md",
  size: 4096,
  checksumSha256: "a".repeat(64),
  checksumMd5: "b".repeat(32),
  attached: true,
  previewUrl: null,
  downloadUrl: "/api/media/signed/token",
};

describe("ForumPostFiles", () => {
  it("lists a file with its type, size, checksums and download", () => {
    render(<ForumPostFiles files={[file]} />);
    expect(screen.getByText("README.md")).toBeTruthy();
    expect(screen.getByText("Markdown · 4 КБ")).toBeTruthy();
    expect(screen.getByText("a".repeat(64))).toBeTruthy();
    expect(screen.getByText("b".repeat(32))).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Завантажити/ }).getAttribute("href"),
    ).toMatch(/^https?:\/\/[^/]+\/api\/media\/signed\/token$/);
  });

  it("asks guests to sign in instead of giving a download", () => {
    render(<ForumPostFiles files={[{ ...file, downloadUrl: null }]} />);
    expect(
      screen
        .getByRole("link", { name: "Увійдіть, щоб завантажити" })
        .getAttribute("href"),
    ).toBe("/login");
  });

  it("leaves pictures placed in the text out of the block", () => {
    const { container } = render(
      <ForumPostFiles files={[{ ...file, attached: false }]} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("does not repeat an attached file inside the post text", () => {
    render(
      <ForumDocument
        documentJson={JSON.stringify({
          content: {
            type: "doc",
            content: [
              { type: "attachment", attrs: { mediaId: "m1", label: "x.md" } },
            ],
          },
        })}
        files={[file]}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});
