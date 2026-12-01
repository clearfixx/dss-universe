/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-topic-row-menu.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies what the topic menu offers and which command it runs.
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
  closeForumTopic: vi.fn(),
  mergeForumTopics: vi.fn(),
  moveForumTopic: vi.fn(),
  reopenForumTopic: vi.fn(),
  setForumTopicArchived: vi.fn(),
  setForumTopicPinned: vi.fn(() => Promise.resolve({ ok: true, data: {} })),
  setForumTopicTrashed: vi.fn(),
}));

import { setForumTopicPinned } from "./forum-actions";
import { ForumTopicRowMenu } from "./forum-topic-row-menu";

afterEach(cleanup);

const topic = {
  id: "t1",
  title: "Кеш у Next.js",
  state: "OPEN",
  pinned: false,
  forumId: "f1",
};

function open(change: Partial<typeof topic> = {}, reopen = false) {
  render(
    <ForumTopicRowMenu
      topic={{ ...topic, ...change }}
      abilities={{ close: !reopen, reopen }}
      forums={[]}
      path="/community/forum/f1"
    />,
  );
  fireEvent.keyDown(
    screen.getByRole("button", { name: "Модерування теми «Кеш у Next.js»" }),
    { key: "Enter" },
  );
  return screen
    .getAllByRole("menuitem")
    .map((item) => item.textContent?.trim());
}

describe("ForumTopicRowMenu", () => {
  it("offers the moderation commands that fit an open topic", () => {
    expect(open()).toEqual([
      "Закріпити",
      "Закрити тему",
      "Перемістити",
      "Об’єднати з темою",
      "В архів",
      "У кошик",
    ]);
  });

  it("offers the reverse commands for a pinned, closed topic", () => {
    const items = open({ pinned: true, state: "CLOSED" }, true);
    expect(items).toContain("Відкріпити");
    expect(items).toContain("Відкрити тему");
    expect(items).not.toContain("Закрити тему");
  });

  it("asks for confirmation, then pins the topic", async () => {
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Закріпити" }));
    expect(setForumTopicPinned).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Закріпити" }));
    await waitFor(() =>
      expect(setForumTopicPinned).toHaveBeenCalledWith(
        "t1",
        true,
        "/community/forum/f1",
      ),
    );
  });
});
