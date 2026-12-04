import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./news-author-actions", () => ({
  findNewsAuthors: vi.fn(),
}));

import { findNewsAuthors } from "./news-author-actions";
import { NewsAuthorPicker } from "./news-author-picker";

type Page = Awaited<ReturnType<typeof findNewsAuthors>>;
const okPage = (items: { id: string; username: string; displayName: string | null }[]): Page => ({
  ok: true,
  data: { items, total: items.length, page: 1, pageSize: 10, totalPages: 1 },
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("NewsAuthorPicker", () => {
  it("keeps the current author visible and loads the first page without a search term", async () => {
    vi.mocked(findNewsAuthors).mockResolvedValue(okPage([{ id: "u1", username: "ana", displayName: "Ана" }]));
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна (cur)" }} onSelect={vi.fn()} />);
    expect(screen.getByText("Поточна (cur)")).toBeTruthy();
    expect(await screen.findByRole("option", { name: /Ана/ })).toBeTruthy();
    expect(findNewsAuthors).toHaveBeenCalledWith({ term: "", page: 1 });
  });

  it("ignores a late reply to an older search", async () => {
    let resolveFirst: (value: Page) => void = () => undefined;
    vi.mocked(findNewsAuthors)
      .mockImplementationOnce(() => new Promise<Page>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce(okPage([{ id: "u2", username: "ana", displayName: "Актуальна" }]));
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна" }} onSelect={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "ana" } });
    expect(await screen.findByRole("option", { name: /Актуальна/ })).toBeTruthy();
    await act(async () => {
      resolveFirst(okPage([{ id: "u9", username: "old", displayName: "Застаріла" }]));
    });
    expect(screen.queryByText("Застаріла")).toBeNull();
    expect(screen.getByText("Актуальна")).toBeTruthy();
  });

  it("does not stay in loading after the first reply when the debounce fires with the same query", async () => {
    vi.mocked(findNewsAuthors).mockResolvedValue(okPage([{ id: "u1", username: "ana", displayName: "Ана" }]));
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна" }} onSelect={vi.fn()} />);
    expect(await screen.findByRole("option", { name: /Ана/ })).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(screen.queryByText("Завантаження кандидатів…")).toBeNull();
    expect(screen.getByRole("option", { name: /Ана/ })).toBeTruthy();
  });

  it("clears the highlighted candidate when the search text changes", async () => {
    vi.mocked(findNewsAuthors).mockResolvedValue(
      okPage([
        { id: "u1", username: "ana", displayName: "Ана" },
        { id: "u2", username: "boris", displayName: null },
      ]),
    );
    const onSelect = vi.fn();
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна" }} onSelect={onSelect} />);
    await screen.findByRole("option", { name: /Ана/ });
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /boris/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.change(input, { target: { value: "bo" } });
    expect(screen.getAllByRole("option").every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
    expect(input.getAttribute("aria-activedescendant")).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("selects the highlighted candidate with the keyboard", async () => {
    vi.mocked(findNewsAuthors).mockResolvedValue(
      okPage([
        { id: "u1", username: "ana", displayName: "Ана" },
        { id: "u2", username: "boris", displayName: null },
      ]),
    );
    const onSelect = vi.fn();
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна" }} onSelect={onSelect} />);
    await screen.findByRole("option", { name: /Ана/ });
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "u2", username: "boris" }));
  });

  it("shows an empty state and an error with a retry", async () => {
    vi.mocked(findNewsAuthors)
      .mockResolvedValueOnce(okPage([]))
      .mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "Тимчасово недоступно." } })
      .mockResolvedValueOnce(okPage([{ id: "u1", username: "ana", displayName: null }]));
    render(<NewsAuthorPicker current={{ id: "cur", label: "Поточна" }} onSelect={vi.fn()} />);
    expect(await screen.findByText("Нікого не знайдено.")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "zz" } });
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(await screen.findByRole("option", { name: /ana/ })).toBeTruthy();
  });
});
