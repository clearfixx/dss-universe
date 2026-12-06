import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/editor/dss-editor", () => ({
  DssEditor: ({ permissions }: { permissions?: readonly string[] }) => (
    <div
      data-testid="editor"
      data-permissions={(permissions ?? []).join(",")}
    />
  ),
}));
vi.mock("./forum-premoderation-actions", () => ({
  submitTopicForReview: vi.fn(),
}));
vi.mock("./forum-actions", () => ({
  createForumTopic: vi.fn(),
  attachForumTopicPoll: vi.fn(),
  getForumSectionTags: vi.fn(() =>
    Promise.resolve({
      ok: true,
      data: Array.from({ length: 7 }, (_, i) => ({
        id: `t${i}`,
        slug: `tag${i}`,
        label: `tag${i}`,
      })),
    }),
  ),
}));

import { attachForumTopicPoll, createForumTopic } from "./forum-actions";
import { submitTopicForReview } from "./forum-premoderation-actions";
import { ForumTopicComposer } from "./forum-topic-composer";

const sections = [
  {
    id: "plain",
    title: "Backend",
    category: "Dev",
    allowsGatedContent: false,
    allowAttachments: true,
  },
  {
    id: "gated",
    title: "Premium",
    category: "Dev",
    allowsGatedContent: true,
    allowAttachments: true,
  },
  {
    id: "text",
    title: "Talk",
    category: "Dev",
    allowsGatedContent: false,
    allowAttachments: false,
  },
];

describe("ForumTopicComposer", () => {
  it("needs a section and a title before publishing", () => {
    render(<ForumTopicComposer sections={sections} initialForumId={null} />);
    const publish = screen.getByRole("button", { name: /Опублікувати тему/ });
    expect(publish).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Розділ (форум)"), {
      target: { value: "plain" },
    });
    fireEvent.change(screen.getByLabelText(/Заголовок теми/), {
      target: { value: "Як налаштувати кеш?" },
    });
    expect(publish).toBeEnabled();
  });

  it("offers hidden blocks only in sections that allow them", () => {
    const { rerender } = render(
      <ForumTopicComposer sections={sections} initialForumId="plain" />,
    );
    expect(screen.getByTestId("editor").dataset.permissions).toBe(
      "MEDIA_UPLOAD",
    );
    rerender(<ForumTopicComposer sections={sections} initialForumId="gated" />);
    fireEvent.change(screen.getByLabelText("Розділ (форум)"), {
      target: { value: "gated" },
    });
    expect(screen.getByTestId("editor").dataset.permissions).toBe(
      "MEDIA_UPLOAD,CONTENT_GATE_CONFIGURE",
    );
    // A section without attachments offers no file tools.
    fireEvent.change(screen.getByLabelText("Розділ (форум)"), {
      target: { value: "text" },
    });
    expect(screen.getByTestId("editor").dataset.permissions).toBe("");
  });

  it("limits curated tags to five", async () => {
    render(<ForumTopicComposer sections={sections} initialForumId="plain" />);
    const tags = await screen.findAllByRole("button", { name: /^#tag/ });
    tags.slice(0, 5).forEach((tag) => fireEvent.click(tag));
    expect(tags[5]).toBeDisabled();
    expect(tags[0]).toHaveAttribute("aria-pressed", "true");
  });

  it("requires a question and two options when a poll is added", () => {
    render(<ForumTopicComposer sections={sections} initialForumId="plain" />);
    fireEvent.change(screen.getByLabelText(/Заголовок теми/), {
      target: { value: "Опитування про стек" },
    });
    const publish = screen.getByRole("button", { name: /Опублікувати тему/ });
    expect(publish).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Додати опитування"));
    expect(publish).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Питання опитування"), {
      target: { value: "Який стек?" },
    });
    fireEvent.change(screen.getByLabelText("Варіант 1"), {
      target: { value: "NestJS" },
    });
    fireEvent.change(screen.getByLabelText("Варіант 2"), {
      target: { value: "Next.js" },
    });
    expect(publish).toBeEnabled();
  });

  it("queues a held topic together with its tags and poll", async () => {
    cleanup();
    vi.mocked(createForumTopic).mockResolvedValue({
      ok: false,
      error: { code: "CONFLICT", message: "wait" },
    });
    vi.mocked(submitTopicForReview).mockResolvedValue({
      ok: true,
      data: "s1",
    });
    render(<ForumTopicComposer sections={sections} initialForumId="plain" />);
    fireEvent.change(screen.getByLabelText(/Заголовок теми/), {
      target: { value: "Опитування про стек" },
    });
    fireEvent.click(
      (await screen.findAllByRole("button", { name: /^#tag/ }))[0],
    );
    fireEvent.click(screen.getByLabelText("Додати опитування"));
    for (const [label, value] of [
      ["Питання опитування", "Який стек?"],
      ["Варіант 1", "NestJS"],
      ["Варіант 2", "Next.js"],
    ]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole("button", { name: /Опублікувати тему/ }));
    await waitFor(() =>
      expect(submitTopicForReview).toHaveBeenCalledWith(
        expect.objectContaining({ forumId: "plain" }),
        {
          tagIds: ["t0"],
          poll: {
            question: "Який стек?",
            options: ["NestJS", "Next.js"],
            maxChoices: 1,
            visibility: "OPEN",
          },
        },
      ),
    );
    expect(attachForumTopicPoll).not.toHaveBeenCalled();
  });

  it("sends the tags with the topic itself", async () => {
    cleanup();
    vi.mocked(createForumTopic).mockResolvedValue({
      ok: true,
      data: { firstPostId: "p1", topic: { id: "t1" } },
    } as never);
    render(<ForumTopicComposer sections={sections} initialForumId="plain" />);
    fireEvent.change(screen.getByLabelText(/Заголовок теми/), {
      target: { value: "Тема з тегом" },
    });
    fireEvent.click(
      (await screen.findAllByRole("button", { name: /^#tag/ }))[0],
    );
    fireEvent.click(screen.getByRole("button", { name: /Опублікувати тему/ }));
    await waitFor(() =>
      expect(createForumTopic).toHaveBeenLastCalledWith(
        expect.objectContaining({ tagIds: ["t0"] }),
      ),
    );
  });
});
