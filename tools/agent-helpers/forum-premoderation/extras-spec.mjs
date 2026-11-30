// One-off edit: composer test for queueing a held topic with tags and a poll.
import { readFileSync, writeFileSync } from "node:fs";

const file = "apps/web/src/features/forum/forum-topic-composer.spec.tsx";
let text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const test = `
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
    fireEvent.click((await screen.findAllByRole("button", { name: /^#tag/ }))[0]);
    fireEvent.click(screen.getByLabelText("Додати опитування"));
    for (const [label, value] of [
      ["Питання опитування", "Який стек?"],
      ["Варіант 1", "NestJS"],
      ["Варіант 2", "Next.js"],
    ]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(
      screen.getByRole("button", { name: /Опублікувати тему/ }),
    );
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
});
`;
text = text.replace(/\n\}\);\n$/, () => "\n" + test);
text = text
  .replace(
    'import { fireEvent, render, screen } from "@testing-library/react";',
    'import {\n  cleanup,\n  fireEvent,\n  render,\n  screen,\n  waitFor,\n} from "@testing-library/react";',
  )
  .replace(
    'import { ForumTopicComposer } from "./forum-topic-composer";',
    'import { attachForumTopicPoll, createForumTopic } from "./forum-actions";\nimport { submitTopicForReview } from "./forum-premoderation-actions";\nimport { ForumTopicComposer } from "./forum-topic-composer";',
  );
writeFileSync(file, text);
