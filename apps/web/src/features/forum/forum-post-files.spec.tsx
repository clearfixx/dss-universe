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
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
  canDownload: true,
  downloadCount: 3,
  canSeeDownloaders: false,
  ownedByViewer: false,
};

vi.mock("./forum-file-actions", () => ({
  downloadForumFile: vi.fn(),
  readForumFileDownloaders: vi.fn(async () => ({
    ok: true,
    data: {
      total: 1,
      items: [
        {
          userId: "u1",
          count: 2,
          lastAt: "2026-12-04T10:00:00.000Z",
          member: { username: "reader", displayName: null },
        },
      ],
    },
  })),
}));

describe("ForumPostFiles", () => {
  it("lists a file with its type, size, checksums and download", () => {
    render(<ForumPostFiles postId="p1" files={[file]} />);
    expect(screen.getByText("README.md")).toBeTruthy();
    expect(screen.getByText("Markdown · 4 КБ")).toBeTruthy();
    expect(screen.getByText("a".repeat(64))).toBeTruthy();
    expect(screen.getByText("b".repeat(32))).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Завантажити README.md" }),
    ).toBeTruthy();
    expect(screen.getByText("Завантажень: 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Хто скачав/ })).toBeNull();
  });

  it("shows the owner who downloaded, with profile links", async () => {
    render(
      <ForumPostFiles
        postId="p1"
        files={[{ ...file, canSeeDownloaders: true }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Хто скачав/ }));
    const link = await screen.findByRole("link", { name: "reader" });
    expect(link.getAttribute("href")).toBe("/profile/reader");
    expect(screen.getByText(/разів: 2/)).toBeTruthy();
  });

  it("asks guests to sign in instead of giving a download", () => {
    render(
      <ForumPostFiles postId="p1" files={[{ ...file, canDownload: false }]} />,
    );
    expect(
      screen
        .getByRole("link", { name: "Увійдіть, щоб завантажити" })
        .getAttribute("href"),
    ).toBe("/login");
  });

  it("leaves pictures placed in the text out of the block", () => {
    const { container } = render(
      <ForumPostFiles postId="p1" files={[{ ...file, attached: false }]} />,
    );
    expect(container.innerHTML).toBe("");
  });

  const gateId = "85d2f9c0-59a9-4f2c-8f63-75cda3077bba";
  const documentOf = (attrs: Record<string, unknown>) =>
    JSON.stringify({
      content: { type: "doc", content: [{ type: "attachment", attrs }] },
    });

  it("shows a lock card without a name for a file the viewer may not open", () => {
    render(
      <ForumPostFiles
        postId="p1"
        files={[]}
        documentJson={documentOf({ gateId, unmet: ["REPUTATION"] })}
      />,
    );
    expect(screen.getByText("Вкладені файли (1)")).toBeTruthy();
    expect(
      screen.getByText("Відкриється, коли виконаєте умови автора."),
    ).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("marks a hidden file the viewer has opened", () => {
    render(
      <ForumPostFiles
        postId="p1"
        files={[file]}
        documentJson={documentOf({ gateId, mediaId: "m1", label: "README.md" })}
      />,
    );
    expect(screen.getByText("Прихований файл, вам відкритий")).toBeTruthy();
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
        // An attached picture has a preview and still stays out of the text.
        files={[{ ...file, previewUrl: "/api/media/signed/preview" }]}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});
