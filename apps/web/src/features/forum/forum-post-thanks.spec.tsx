/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-post-thanks.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the thanks button and the «Подякували» block.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ForumPostThanks } from "./forum-post-thanks";
import { setForumPostThanks } from "./forum-thanks-actions";

vi.mock("./forum-thanks-actions", () => ({
  setForumPostThanks: vi.fn(async () => ({ ok: true, data: true })),
}));

const members = Array.from({ length: 7 }, (_, index) => ({
  id: `u${index}`,
  username: `reader${index}`,
  displayName: null,
  avatarUrl: null,
}));

describe("ForumPostThanks", () => {
  it("shows five avatars, the rest as a number and every name", () => {
    render(
      <ForumPostThanks
        postId="p1"
        path="/t"
        canThank={false}
        thanks={{ total: 7, viewerThanked: false, members }}
      />,
    );
    expect(screen.getByText("+2")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "reader6" }).getAttribute("href"),
    ).toBe("/profile/reader6");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has no block before the first thanks and thanks on click", async () => {
    render(
      <ForumPostThanks
        postId="p1"
        path="/t"
        canThank
        thanks={{ total: 0, viewerThanked: false, members: [] }}
      />,
    );
    expect(screen.queryByRole("region", { name: "Подякували" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Подякувати" }));
    await waitFor(() =>
      expect(setForumPostThanks).toHaveBeenCalledWith("p1", true, "/t"),
    );
  });
});
