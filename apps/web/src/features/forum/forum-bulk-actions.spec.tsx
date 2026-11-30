/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bulk-actions.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies selection, which actions are offered, and partial failures.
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
  moveForumTopic: vi.fn(),
  reopenForumTopic: vi.fn(),
  setForumTopicArchived: vi.fn(),
  setForumTopicPinned: vi.fn(),
  setForumTopicTrashed: vi.fn(),
}));

import { closeForumTopic } from "./forum-actions";
import {
  ForumBulkProvider,
  ForumBulkToolbar,
  ForumTopicSlot,
} from "./forum-bulk-actions";
import { bulkTargets } from "./forum-bulk-model";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const topics = [
  { id: "a", title: "Перша", state: "OPEN", pinned: false },
  { id: "b", title: "Друга", state: "OPEN", pinned: true },
  { id: "c", title: "Третя", state: "CLOSED", pinned: false },
];

function section() {
  render(
    <ForumBulkProvider topics={topics}>
      <ForumBulkToolbar forums={[]} forumId="f1" />
      {topics.map((topic) => (
        <ForumTopicSlot key={topic.id} topicId={topic.id} title={topic.title}>
          <button type="button">меню {topic.title}</button>
        </ForumTopicSlot>
      ))}
    </ForumBulkProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Масові дії" }));
}

const box = (title: string) =>
  screen.getByRole("checkbox", { name: `Вибрати тему «${title}»` });

describe("forum bulk actions", () => {
  it("applies each action only to the topics it fits", () => {
    const ids = (action: Parameters<typeof bulkTargets>[0]) =>
      bulkTargets(action, topics).map(({ id }) => id);
    expect(ids("close")).toEqual(["a", "b"]);
    expect(ids("reopen")).toEqual(["c"]);
    expect(ids("pin")).toEqual(["a", "c"]);
    expect(ids("unpin")).toEqual(["b"]);
    expect(ids("unarchive")).toEqual([]);
  });

  it("swaps menus for checkboxes and back", () => {
    section();
    expect(screen.queryByRole("button", { name: "меню Перша" })).toBeNull();
    fireEvent.click(box("Третя"));
    expect(screen.getByRole("status").textContent).toBe("Вибрано: 1");
    expect(screen.getByRole("button", { name: "Відкрити" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Закрити" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Завершити" }));
    expect(screen.getByRole("button", { name: "меню Перша" })).toBeTruthy();
  });

  it("confirms once and keeps only the failed topics selected", async () => {
    vi.mocked(closeForumTopic)
      .mockResolvedValueOnce({ ok: true, data: {} as never })
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "ACCESS_DENIED", message: "Недостатньо прав." },
      });
    section();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Вибрати всі на сторінці" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Закрити" }));
    expect(screen.getByText(/Тем: 2\. Пропущено.*: 1\./)).toBeTruthy();
    expect(closeForumTopic).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "Закрити" }).at(-1)!);
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "Виконано 1 з 2. «Друга»: Недостатньо прав.",
      ),
    );
    expect(vi.mocked(closeForumTopic).mock.calls).toEqual([["a"], ["b"]]);
    // The open dialog hides the page from assistive technology.
    const open = (title: string) =>
      screen.getByRole<HTMLInputElement>("checkbox", {
        name: `Вибрати тему «${title}»`,
        hidden: true,
      });
    expect(open("Друга").checked).toBe(true);
    expect(open("Перша").checked).toBe(false);
  });
});
