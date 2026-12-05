import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
vi.mock("./news-categories-actions", () => ({
  saveNewsCategory: vi.fn(),
}));
vi.mock("./news-category-icon-field", () => ({
  NewsCategoryIconField: () => null,
}));
vi.mock("@/features/newsroom/news-image-field", () => ({
  NewsImageField: () => null,
}));

import { saveNewsCategory } from "./news-categories-actions";
import { NewsCategoriesManager } from "./news-categories-manager";
import type { ManagedNewsCategory } from "./news-categories-model";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function category(overrides: Partial<ManagedNewsCategory> & Pick<ManagedNewsCategory, "id" | "name" | "slug">): ManagedNewsCategory {
  return {
    parentId: null,
    description: null,
    icon: null,
    bannerMediaId: null,
    sortOrder: 0,
    accessMode: "PUBLIC",
    audienceKeys: [],
    allowedPostTypes: ["STANDARD"],
    articleCount: 0,
    childCount: 0,
    switches: { active: true, allowComments: true, allowIndexing: true, allowRating: true, searchable: true },
    seo: { title: null, description: null, keywords: null, ogTitle: null, ogDescription: null, ogImageMediaId: null },
    createdAt: "2026-12-04T00:00:00Z",
    updatedAt: "2026-12-04T00:00:00Z",
    ...overrides,
  } as ManagedNewsCategory;
}

const audience = { roles: [], groups: [] };
const restrictedParent = category({
  id: "parent",
  name: "Команда",
  slug: "team",
  accessMode: "RESTRICTED",
  audienceKeys: ["group:team"],
  childCount: 1,
});
const otherRoot = category({ id: "other", name: "Огляди", slug: "reviews" });

function rowEdit(name: string) {
  const row = screen
    .getAllByRole("listitem")
    .find((item) => item.querySelector("p.font-semibold")?.textContent === name);
  if (!row) throw new Error("row not found: " + name);
  return within(row).getByRole("button", { name: "Редагувати" });
}

function renderManager(categories: ManagedNewsCategory[]) {
  return render(<NewsCategoriesManager categories={categories} audience={audience} />);
}

describe("NewsCategoriesManager inherited limits", () => {
  it("shows the parent's limit as soon as a restricted parent is chosen in the form", () => {
    renderManager([restrictedParent, otherRoot]);
    fireEvent.click(screen.getByRole("button", { name: "Нова категорія" }));
    expect(screen.queryByText(/обмежена групами/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Батьківська категорія"), { target: { value: "parent" } });
    expect(screen.getByText(/обмежена групами/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Батьківська категорія"), { target: { value: "" } });
    expect(screen.queryByText(/обмежена групами/)).toBeNull();
  });

  it("uses the category's own access mode from the form, not the stored value", () => {
    renderManager([restrictedParent, otherRoot]);
    fireEvent.click(screen.getByRole("button", { name: "Нова категорія" }));
    fireEvent.change(screen.getByLabelText("Батьківська категорія"), { target: { value: "parent" } });
    expect(screen.getByText(/Власні налаштування категорії не змінені/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Доступ" }));
    fireEvent.click(screen.getByLabelText("Лише вибраним групам користувачів"));
    expect(screen.queryByText(/Власні налаштування категорії не змінені/)).toBeNull();
  });
});

describe("NewsCategoriesManager form state safety", () => {
  it("asks before leaving a category with unsaved changes and keeps them when the user stays", () => {
    renderManager([otherRoot, category({ id: "b", name: "Анонси", slug: "news-b" })]);
    fireEvent.click(rowEdit("Огляди"));
    const name = screen.getByLabelText("Назва") as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Огляди змінено" } });
    fireEvent.click(rowEdit("Анонси"));
    const dialog = screen.getByRole("dialog", { name: "Відкинути незбережені зміни?" });
    expect(dialog).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Продовжити редагування" }));
    expect((screen.getByLabelText("Назва") as HTMLInputElement).value).toBe("Огляди змінено");
  });

  it("asks before a client link leaves the editor with unsaved changes, and follows it only after discard", () => {
    renderManager([otherRoot]);
    fireEvent.click(rowEdit("Огляди"));
    fireEvent.change(screen.getByLabelText("Назва"), { target: { value: "Змінено" } });
    const link = document.createElement("a");
    link.setAttribute("href", "/command-deck/users");
    document.body.appendChild(link);
    fireEvent.click(link);
    expect(push).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Відкинути незбережені зміни?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Відкинути зміни" }));
    expect(push).toHaveBeenCalledWith("/command-deck/users");
    link.remove();
  });

  it("switches to the other category after the user discards the changes", async () => {
    renderManager([otherRoot, category({ id: "b", name: "Анонси", slug: "news-b" })]);
    fireEvent.click(rowEdit("Огляди"));
    fireEvent.change(screen.getByLabelText("Назва"), { target: { value: "Чернетка" } });
    fireEvent.click(rowEdit("Анонси"));
    fireEvent.click(screen.getByRole("button", { name: "Відкинути зміни" }));
    await waitFor(() =>
      expect((screen.getByLabelText("Назва") as HTMLInputElement).value).toBe("Анонси"),
    );
  });

  it("locks the rows and the close action while a save is running", async () => {
    let finish: (value: { ok: true; data: null }) => void = () => undefined;
    vi.mocked(saveNewsCategory).mockImplementation(
      () => new Promise((resolve) => (finish = resolve as typeof finish)),
    );
    renderManager([otherRoot]);
    fireEvent.click(rowEdit("Огляди"));
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Збереження…" })).toBeTruthy());
    expect((screen.getByRole("button", { name: "Редагувати" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Скасувати" }) as HTMLButtonElement).disabled).toBe(true);
    finish({ ok: true, data: null });
  });
});
