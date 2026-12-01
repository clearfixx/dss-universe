/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bookmark-button.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the bookmark toggle.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./forum-bookmark-actions", () => ({
  setForumBookmark: vi.fn((_id: string, saved: boolean) =>
    Promise.resolve({ ok: true, data: saved }),
  ),
}));

import { setForumBookmark } from "./forum-bookmark-actions";
import { ForumBookmarkButton } from "./forum-bookmark-button";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const props = { postId: "p1", postNumber: 3, className: "" };

describe("ForumBookmarkButton", () => {
  it("saves and then removes the bookmark", async () => {
    render(<ForumBookmarkButton {...props} saved={false} signedIn />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    await waitFor(() =>
      expect(button.getAttribute("aria-pressed")).toBe("true"),
    );
    expect(setForumBookmark).toHaveBeenLastCalledWith("p1", true);
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() =>
      expect(button.getAttribute("aria-pressed")).toBe("false"),
    );
    expect(setForumBookmark).toHaveBeenLastCalledWith("p1", false);
  });

  it("is disabled for a guest", () => {
    render(<ForumBookmarkButton {...props} saved={false} signedIn={false} />);
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
