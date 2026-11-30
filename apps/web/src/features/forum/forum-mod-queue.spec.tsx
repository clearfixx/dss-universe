/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-mod-queue.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the moderation queue and its two decisions.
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./forum-actions", () => ({
  moderateForumPost: vi.fn(() => Promise.resolve({ ok: true, data: {} })),
}));
vi.mock("./forum-premoderation-actions", () => ({
  approveSubmission: vi.fn(() => Promise.resolve({ ok: true, data: "p9" })),
  rejectSubmission: vi.fn(),
}));
vi.mock("./forum-report-actions", () => ({
  dismissForumPostReports: vi.fn(() =>
    Promise.resolve({ ok: true, data: true }),
  ),
}));

import { moderateForumPost } from "./forum-actions";
import { ForumModQueue } from "./forum-mod-queue";
import { approveSubmission } from "./forum-premoderation-actions";
import { dismissForumPostReports } from "./forum-report-actions";
import { reportCount } from "./forum-report-model";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const queue = {
  total: 1,
  items: [
    {
      postId: "p1",
      postNumber: 3,
      topicId: "t1",
      topicTitle: "Node.js",
      forumTitle: "Backend",
      author: { username: "crypto_guru", displayName: null },
      excerpt: "Заробляйте щотижня",
      autoHidden: false,
      category: "SPAM" as const,
      reports: [
        {
          reporter: { username: "taras", displayName: "Тарас" },
          category: "SPAM" as const,
          comment: "реклама",
          createdAt: "2026-11-30T10:00:00.000Z",
        },
      ],
    },
  ],
};

describe("ForumModQueue", () => {
  it("shows the reason, the count and the post", () => {
    render(<ForumModQueue queue={queue} />);
    expect(screen.getByText("спам · 1 скарга")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Заробляйте щотижня" })
        .getAttribute("href"),
    ).toBe("/community/forum/posts/p1");
    expect(screen.queryByRole("tab", { name: /Апеляції/ })).toBeNull();
  });

  it("dismisses a false report after confirmation", async () => {
    render(<ForumModQueue queue={queue} />);
    fireEvent.click(screen.getByRole("button", { name: "Скарга хибна" }));
    expect(dismissForumPostReports).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Скарга хибна" }).at(-1)!,
    );
    await waitFor(() =>
      expect(dismissForumPostReports).toHaveBeenCalledWith("p1"),
    );
  });

  it("hides the post with the reason taken from the report", async () => {
    render(<ForumModQueue queue={queue} />);
    fireEvent.click(screen.getByRole("button", { name: "Приховати" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Приховати" }).at(-1)!,
    );
    await waitFor(() =>
      expect(moderateForumPost).toHaveBeenCalledWith(
        "p1",
        "HIDE",
        "Скарга: спам",
        "/community",
      ),
    );
  });

  it("offers administrators the appeals tab", () => {
    render(
      <ForumModQueue
        queue={{ total: 0, items: [] }}
        appeals={{
          total: 1,
          items: [
            { id: "a1", name: "Ірина", createdAt: "2026-11-30T10:00:00.000Z" },
          ],
        }}
      />,
    );
    expect(screen.getByText("Нових скарг немає.")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Апеляції/ }));
    expect(screen.getByText(/Апеляція на бан: Ірина/)).toBeTruthy();
  });

  it("approves a waiting post from the premoderation tab", async () => {
    render(
      <ForumModQueue
        queue={{ total: 0, items: [] }}
        submissions={{
          total: 1,
          items: [
            {
              id: "s1",
              forumId: "f1",
              forumTitle: "Backend",
              topicId: "t1",
              title: "Node.js",
              status: "PENDING",
              documentJson: "{}",
              excerpt: "Перша відповідь",
              tags: ["node"],
              poll: {
                question: "Що обрати?",
                options: ["A", "B"],
                visibility: "ANONYMOUS",
                maxChoices: 1,
              },
              createdAt: "2026-11-30T10:00:00.000Z",
              rejectionReason: null,
              author: { username: "newbie", displayName: null },
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Премодерація/ }));
    expect(screen.getByText("Перша відповідь")).toBeTruthy();
    expect(screen.getByText("#node")).toBeTruthy();
    expect(screen.getByText("Опитування: Що обрати?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Схвалити" }));
    expect(approveSubmission).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Схвалити" }).at(-1)!,
    );
    await waitFor(() => expect(approveSubmission).toHaveBeenCalledWith("s1"));
  });

  it("lists auto-hidden posts and keeps a first post unhideable", () => {
    const first = { ...queue.items[0], postNumber: 1, autoHidden: true };
    render(
      <ForumModQueue
        queue={{ total: 0, items: [] }}
        autoHidden={{ total: 1, items: [first] }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Автоприховано/ }));
    expect(screen.getByText("приховано автоматично")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Скарга хибна" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Приховати" })).toBeNull();
  });

  it("declines the count in Ukrainian", () => {
    expect([1, 2, 5, 11, 22].map(reportCount)).toEqual([
      "1 скарга",
      "2 скарги",
      "5 скарг",
      "11 скарг",
      "22 скарги",
    ]);
  });
});
