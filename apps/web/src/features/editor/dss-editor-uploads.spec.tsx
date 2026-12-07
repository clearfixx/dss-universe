/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/dss-editor-uploads.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies adding files by drop and paste: the metadata warning, processing
 * states, automatic insertion and the busy signal that holds publishing.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DssEditor } from "./dss-editor";
import { editorMediaStatus, uploadEditorMedia } from "./editor-actions";
import { UPLOAD_POLL_MS } from "./use-editor-uploads";

vi.mock("./editor-actions", () => ({
  createEditorContentGate: vi.fn(),
  runEditorAiCommand: vi.fn(),
  searchEditorMedia: vi.fn(),
  searchMentionMembers: vi.fn(),
  uploadEditorMedia: vi.fn(),
  editorMediaStatus: vi.fn(),
}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function editor(permissions: readonly "MEDIA_UPLOAD"[]) {
  const busy = vi.fn();
  const view = render(
    <DssEditor
      profile="FORUM_REPLY"
      permissions={permissions}
      onUploadingChange={busy}
    />,
  );
  await tick(10);
  const surface = screen.getByRole("region", { name: "DSS Editor" });
  const value = () =>
    view.container.querySelector<HTMLInputElement>('input[type="hidden"]')!
      .value;
  return { surface, value, busy };
}

const drop = (target: Element, files: File[]) =>
  fireEvent.drop(target, { dataTransfer: { types: ["Files"], files } });

describe("DSS Editor uploads", () => {
  it("shows progress, holds publishing and inserts the file once ready", async () => {
    vi.mocked(uploadEditorMedia).mockResolvedValue({
      ok: true,
      mediaId: "media-1",
    });
    vi.mocked(editorMediaStatus)
      .mockResolvedValueOnce("PROCESSING")
      .mockResolvedValue("READY");
    const { surface, value, busy } = await editor(["MEDIA_UPLOAD"]);

    drop(surface, [new File(["zip"], "project.zip")]);
    await tick();
    expect(screen.getByText("Перевіряється та обробляється…")).toBeTruthy();
    expect(busy).toHaveBeenLastCalledWith(true);
    expect(value()).not.toContain("media-1");

    await tick(UPLOAD_POLL_MS * 2);
    expect(value()).toContain('"mediaId":"media-1"');
    expect(value()).toContain('"label":"project.zip"');
    expect(screen.queryByText("project.zip зі списку")).toBeNull();
    expect(
      screen.queryByRole("list", { name: "Завантаження файлів" }),
    ).toBeNull();
    expect(busy).toHaveBeenLastCalledWith(false);
  });

  it("reports a lost status connection without waiting for the full processing timeout", async () => {
    vi.mocked(uploadEditorMedia).mockResolvedValue({
      ok: true,
      mediaId: "media-1",
    });
    vi.mocked(editorMediaStatus).mockResolvedValue(null);
    const { surface, busy } = await editor(["MEDIA_UPLOAD"]);
    drop(surface, [new File(["file"], "notes.txt")]);
    await tick(UPLOAD_POLL_MS * 3);
    expect(screen.getByText(/Не вдалося перевірити стан файлу/)).toBeTruthy();
    expect(busy).toHaveBeenLastCalledWith(false);
  });

  it("leaves no blank lines between several files", async () => {
    vi.mocked(uploadEditorMedia)
      .mockResolvedValueOnce({ ok: true, mediaId: "media-1" })
      .mockResolvedValueOnce({ ok: true, mediaId: "media-2" });
    vi.mocked(editorMediaStatus).mockResolvedValue("READY");
    const { surface, value } = await editor(["MEDIA_UPLOAD"]);

    drop(surface, [new File(["a"], "a.zip"), new File(["b"], "b.zip")]);
    await tick(UPLOAD_POLL_MS * 2);

    const blocks = (
      JSON.parse(value()) as { content: { content: { type: string }[] } }
    ).content.content.map(({ type }) => type);
    expect(blocks).toEqual(["attachment", "attachment", "paragraph"]);
  });

  it("asks before attaching a pasted image and can be cancelled", async () => {
    vi.mocked(uploadEditorMedia).mockResolvedValue({
      ok: false,
      error: "Сервер не прийняв файл.",
    });
    const { surface, busy } = await editor(["MEDIA_UPLOAD"]);
    const paste = () =>
      fireEvent.paste(surface, {
        clipboardData: {
          files: [new File(["png"], "image.png", { type: "image/png" })],
          getData: () => "",
        },
      });

    paste();
    await tick();
    expect(screen.getByRole("alert").textContent).toContain("GPS-координати");
    expect(busy).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    await tick();
    expect(uploadEditorMedia).not.toHaveBeenCalled();
    expect(busy).toHaveBeenLastCalledWith(false);

    paste();
    await tick();
    fireEvent.click(screen.getByRole("button", { name: "Завантажити як є" }));
    await tick();
    expect(uploadEditorMedia).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Сервер не прийняв файл.")).toBeTruthy();
    // A failed file no longer holds publishing and can be dismissed.
    expect(busy).toHaveBeenLastCalledWith(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Прибрати image.png зі списку" }),
    );
    expect(screen.queryByText("Сервер не прийняв файл.")).toBeNull();
  });

  it("explains a rejected type without sending it", async () => {
    const { surface } = await editor(["MEDIA_UPLOAD"]);
    drop(surface, [new File(["x"], "tool.exe")]);
    await tick();
    expect(screen.getByText(/Такий тип не підтримується/)).toBeTruthy();
    expect(uploadEditorMedia).not.toHaveBeenCalled();
  });

  it("ignores dropped files where the section takes none", async () => {
    const { surface } = await editor([]);
    drop(surface, [new File(["zip"], "project.zip")]);
    await tick();
    expect(screen.queryByText("project.zip")).toBeNull();
    expect(uploadEditorMedia).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Прикріпити файл" }),
    ).toBeNull();
  });
});
