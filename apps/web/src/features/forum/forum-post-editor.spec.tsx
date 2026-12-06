import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./forum-actions", () => ({
  addForumStaffNote: vi.fn(),
  attachForumTopicPoll: vi.fn(),
  editForumPost: vi.fn(),
  setForumTopicKind: vi.fn(),
}));
vi.mock("@/features/editor/dss-editor", () => ({ DssEditor: () => null }));
const setEditing = vi.fn();
vi.mock("./forum-post-edit-scope", () => ({
  useForumPostEdit: () => ({ editing: true, setEditing }),
}));

import {
  addForumStaffNote,
  attachForumTopicPoll,
  editForumPost,
  setForumTopicKind,
} from "./forum-actions";
import { ForumPostEditor } from "./forum-post-editor";

const ok = { ok: true, data: { revision: 5 } } as never;
const broken = {
  ok: false,
  error: { code: "UNKNOWN", message: "Збій." },
} as never;

function open() {
  render(
    <ForumPostEditor
      post={{ id: "p", number: 1, revision: 4, documentJson: "{}" }}
      topicTitle="Тема"
      path="/t"
      staffRoles={["MODERATOR"]}
      topic={{ id: "t", kind: "DISCUSSION", canAddPoll: true }}
    >
      {null}
    </ForumPostEditor>,
  );
}

/** Waits out the previous attempt: the button is disabled while it runs. */
async function save() {
  const button = await waitFor(() => {
    const found = screen.getByRole<HTMLButtonElement>("button", {
      name: "Зберегти зміни",
    });
    expect(found.disabled).toBe(false);
    return found;
  });
  fireEvent.click(button);
}
const alertText = (text: RegExp) =>
  waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(text));

function fillPoll() {
  fireEvent.click(screen.getByLabelText("Додати опитування"));
  fireEvent.change(screen.getByLabelText("Питання опитування"), {
    target: { value: "Коли?" },
  });
  const options = screen.getAllByLabelText(/^Варіант/);
  fireEvent.change(options[0]!, { target: { value: "Зараз" } });
  fireEvent.change(options[1]!, { target: { value: "Потім" } });
}

describe("ForumPostEditor partial save", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(editForumPost).mockResolvedValue(ok);
    vi.mocked(setForumTopicKind).mockResolvedValue(ok);
    vi.mocked(attachForumTopicPoll).mockResolvedValue(ok);
    vi.mocked(addForumStaffNote).mockResolvedValue(ok);
  });

  it("repeats only the failed type change, keeping what was typed", async () => {
    vi.mocked(setForumTopicKind).mockResolvedValueOnce(broken);
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Питання" }));
    await save();
    await alertText(/тип не змінено/);
    expect(
      screen.getByRole<HTMLInputElement>("radio", { name: "Питання" }).checked,
    ).toBe(true);
    await save();
    await waitFor(() => expect(setEditing).toHaveBeenCalledWith(false));
    expect(editForumPost).toHaveBeenCalledTimes(1);
    expect(setForumTopicKind).toHaveBeenCalledTimes(2);
  });

  it("does not repeat the type or the poll when the staff tag fails", async () => {
    vi.mocked(addForumStaffNote).mockResolvedValueOnce(broken);
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Питання" }));
    fillPoll();
    fireEvent.click(screen.getByRole("button", { name: /Тег модератора/ }));
    fireEvent.change(screen.getByLabelText(/текст у рамці/), {
      target: { value: "Увага" },
    });
    await save();
    await alertText(/тег не додано/);
    expect(
      screen.getByLabelText<HTMLTextAreaElement>(/текст у рамці/).value,
    ).toBe("Увага");
    await save();
    await waitFor(() => expect(setEditing).toHaveBeenCalledWith(false));
    expect(editForumPost).toHaveBeenCalledTimes(1);
    expect(setForumTopicKind).toHaveBeenCalledTimes(1);
    expect(attachForumTopicPoll).toHaveBeenCalledTimes(1);
    expect(addForumStaffNote).toHaveBeenCalledTimes(2);
  });

  it("saves a title changed after a partial failure on the new revision", async () => {
    vi.mocked(attachForumTopicPoll).mockResolvedValueOnce(broken);
    open();
    fillPoll();
    await save();
    await alertText(/опитування не додано/);
    fireEvent.change(screen.getByLabelText("Заголовок теми"), {
      target: { value: "Нова тема" },
    });
    await save();
    await waitFor(() => expect(setEditing).toHaveBeenCalledWith(false));
    expect(vi.mocked(editForumPost).mock.calls[1]![0]).toMatchObject({
      expectedRevision: 5,
      title: "Нова тема",
    });
    expect(attachForumTopicPoll).toHaveBeenCalledTimes(2);
  });
});
