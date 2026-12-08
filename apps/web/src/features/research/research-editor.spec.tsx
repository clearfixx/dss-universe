import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  editorMediaStatus,
  uploadEditorMedia,
} from "@/features/editor/editor-actions";
import { UPLOAD_POLL_MS } from "@/features/editor/use-editor-uploads";

import { createResearchDraft } from "./research-actions";
import { ResearchEditor } from "./research-editor";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/editor/dss-editor", () => ({
  DssEditor: () => <div data-testid="wiki-editor" />,
}));
vi.mock("@/features/editor/editor-actions", () => ({
  uploadEditorMedia: vi.fn(),
  editorMediaStatus: vi.fn(),
}));
vi.mock("./research-actions", () => ({
  createResearchDraft: vi.fn(),
  saveResearchDraft: vi.fn(),
  submitResearchDraft: vi.fn(),
}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("saves selected cover and tags with a new Research Lab draft", async () => {
  vi.mocked(uploadEditorMedia).mockResolvedValue({
    ok: true,
    mediaId: "cover-media-id",
  });
  vi.mocked(editorMediaStatus).mockResolvedValue("READY");
  vi.mocked(createResearchDraft).mockResolvedValue({
    pageId: "page-id",
    draftId: "draft-id",
    version: 1,
  });
  render(<ResearchEditor canSelfPublish={false} />);
  fireEvent.change(screen.getByLabelText("Заголовок"), {
    target: { value: "Дослідження" },
  });
  fireEvent.change(screen.getByLabelText("Адреса (slug)"), {
    target: { value: "doslidzhennia" },
  });
  fireEvent.change(screen.getByLabelText("Теги (через кому)"), {
    target: { value: "Дані, Штучний інтелект" },
  });
  fireEvent.change(screen.getByLabelText("Обкладинка"), {
    target: {
      files: [new File(["image"], "cover.png", { type: "image/png" })],
    },
  });
  await act(() => vi.advanceTimersByTimeAsync(UPLOAD_POLL_MS * 2));
  expect(screen.getByText("Обкладинку вибрано.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Зберегти чернетку" }));
  await act(() => Promise.resolve());
  expect(createResearchDraft).toHaveBeenCalledWith(
    expect.objectContaining({
      coverMediaId: "cover-media-id",
      tagNames: ["Дані", "Штучний інтелект"],
    }),
  );
  expect(uploadEditorMedia).toHaveBeenCalledWith(
    "image",
    expect.any(FormData),
    "content-image",
  );
});

it("never overwrites a draft whose stored document is invalid", () => {
  const draft = {
    id: "draft-id",
    pageId: "page-id",
    version: 3,
    title: "Збережена стаття",
    summary: "Опис",
    proposedSlug: "stored-page",
    documentJson: "{broken-json",
    coverMediaId: null,
    tagNames: [],
    basePublishedRevisionId: null,
    updatedAt: new Date().toISOString(),
  } as NonNullable<React.ComponentProps<typeof ResearchEditor>["draft"]>;
  render(<ResearchEditor draft={draft} canSelfPublish={false} />);
  expect(screen.getByRole("alert").textContent).toContain(
    "збереження заблоковано",
  );
  expect(screen.queryByTestId("wiki-editor")).toBeNull();
  expect(
    (
      screen.getByRole("button", {
        name: "Зберегти чернетку",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(
    screen.getByLabelText("Початкові дані пошкодженої чернетки"),
  ).toHaveProperty("value", "{broken-json");
});
