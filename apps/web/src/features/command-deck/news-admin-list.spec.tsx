import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./news-author-actions", () => ({
  findNewsAuthors: vi.fn(),
}));
vi.mock("./news-admin-actions", () => ({
  archiveNewsArticle: vi.fn(),
  changeNewsAuthor: vi.fn(),
  unpublishNewsArticle: vi.fn(),
}));

import {
  archiveNewsArticle,
  unpublishNewsArticle,
} from "./news-admin-actions";
import { NewsAdminList, type NewsAdminRow } from "./news-admin-list";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const row = (
  id: string,
  status: NewsAdminRow["status"],
): NewsAdminRow => ({
  id,
  title: `Стаття ${id}`,
  shortText: "Короткий опис статті",
  status,
  authorId: "author-1",
  publishedAt: "2026-12-01T10:00:00Z",
  displayPublishedAt: null,
  createdAt: "2026-12-01T09:00:00Z",
});
const pageInfo = { page: 1, totalPages: 1, total: 2 };

describe("NewsAdminList", () => {
  it("shows the empty state when there are no articles", () => {
    render(<NewsAdminList rows={[]} authorLabels={{ "author-1": "Редакторка" }} pageInfo={{ page: 1, totalPages: 0, total: 0 }} />);
    expect(screen.getByText(/Новин ще немає/)).toBeTruthy();
  });

  it("offers take-down only for published articles and edit for every row", () => {
    render(
      <NewsAdminList
        rows={[row("p", "PUBLISHED"), row("d", "DRAFT")]}
        authorLabels={{ "author-1": "Редакторка" }}
        pageInfo={pageInfo}
      />,
    );
    expect(screen.getAllByRole("button", { name: "Зняти з публікації" })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Редагувати" })).toHaveLength(2);
    expect(screen.getAllByText("Редакторка")).toHaveLength(2);
  });

  it("requires a confirmation step before archiving and shows the API refusal", async () => {
    vi.mocked(archiveNewsArticle).mockResolvedValue({
      ok: false,
      error: { code: "ACCESS_DENIED", message: "Administrative role is required." },
    } as never);
    render(<NewsAdminList rows={[row("p", "PUBLISHED")]} authorLabels={{ "author-1": "Редакторка" }} pageInfo={pageInfo} />);

    fireEvent.click(screen.getByRole("button", { name: "Архівувати" }));
    expect(archiveNewsArticle).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Підтвердження дії" });
    fireEvent.click(within(group).getByRole("button", { name: "Архівувати" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe("Administrative role is required."),
    );
    expect(archiveNewsArticle).toHaveBeenCalledWith("p");
  });

  it("can cancel a pending take-down without calling the API", () => {
    render(<NewsAdminList rows={[row("p", "PUBLISHED")]} authorLabels={{ "author-1": "Редакторка" }} pageInfo={pageInfo} />);
    fireEvent.click(screen.getByRole("button", { name: "Зняти з публікації" }));
    fireEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(unpublishNewsArticle).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Підтвердження дії" })).toBeNull();
  });
});

