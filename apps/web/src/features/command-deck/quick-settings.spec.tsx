/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/quick-settings.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the quick settings save plan and dialog.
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
vi.mock("./quick-settings-actions", () => ({
  loadQuickSettings: vi.fn(),
  saveQuickSettings: vi.fn(),
}));

import { loadQuickSettings, saveQuickSettings } from "./quick-settings-actions";
import { QuickSettingsButton } from "./quick-settings-button";
import { planQuickSave, type QuickSource } from "./quick-settings-model";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const forum = (id: string, position: number) => ({
  id,
  categoryId: "c1",
  parentId: null,
  slug: id,
  title: id.toUpperCase(),
  description: null,
  position,
  active: true,
  allowsGatedContent: true,
  allowTopics: true,
  allowReplies: false,
  allowPolls: true,
  allowAttachments: true,
  listed: true,
  searchable: true,
  showCounts: true,
  pinnedLimit: 3,
  attachmentMaxMb: null,
  attachmentFormats: [],
  autoCloseDays: null,
  gateViewRole: "MEMBER" as const,
  gateCreateRole: "MEMBER" as const,
  gateBlockTypes: [],
  subforums: [],
});

const source: QuickSource = {
  forumCategories: [
    {
      id: "c1",
      slug: "c1",
      title: "Категорія",
      description: "Опис",
      position: 0,
      active: true,
      visibility: "PUBLIC",
      audienceKeys: [],
      forums: [forum("a", 0), forum("b", 1), forum("c", 2)],
    },
  ],
};
const target = { kind: "forum", id: "b" } as const;

describe("planQuickSave", () => {
  const unchanged = { title: "B", description: "", order: ["a", "b", "c"] };

  it("writes nothing when nothing changed", () => {
    expect(planQuickSave(source, target, unchanged)).toEqual({
      categories: [],
      forums: [],
    });
  });

  it("renames one forum and keeps its other settings", () => {
    const plan = planQuickSave(source, target, {
      ...unchanged,
      title: " Нова ",
      description: "Про форум",
    })!;
    expect(plan.forums).toHaveLength(1);
    expect(plan.forums[0]).toMatchObject({
      id: "b",
      resetAccess: false,
      input: {
        title: "Нова",
        description: "Про форум",
        position: 1,
        allowReplies: false,
        pinnedLimit: 3,
      },
    });
    expect(plan.forums[0]).not.toHaveProperty("access");
    expect(plan.forums[0]!.input).not.toHaveProperty("subforums");
  });

  it("moves a forum without renaming its neighbours", () => {
    const plan = planQuickSave(source, target, {
      ...unchanged,
      order: ["b", "a", "c"],
    })!;
    expect(
      plan.forums.map(({ id, input }) => [id, input.position, input.title]),
    ).toEqual([
      ["a", 1, "A"],
      ["b", 0, "B"],
    ]);
  });

  it("refuses an order that no longer matches the neighbours", () => {
    expect(
      planQuickSave(source, target, { ...unchanged, order: ["a", "b"] }),
    ).toBeNull();
    expect(
      planQuickSave(source, target, { ...unchanged, order: ["a", "b", "b"] }),
    ).toBeNull();
  });
});

describe("QuickSettingsButton", () => {
  it("moves the section with the arrows and saves the new order", async () => {
    vi.mocked(loadQuickSettings).mockResolvedValue({
      title: "B",
      description: "",
      siblings: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
      ],
    });
    vi.mocked(saveQuickSettings).mockResolvedValue({ ok: true });
    render(<QuickSettingsButton target={target} name="B" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Налаштувати форум «B»" }),
    );
    const up = await screen.findByRole("button", { name: "Вгору" });
    expect(screen.getByRole("button", { name: "Вниз" })).toBeDisabled();
    fireEvent.click(up);
    expect(up).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    await waitFor(() =>
      expect(saveQuickSettings).toHaveBeenCalledWith(target, {
        title: "B",
        description: "",
        order: ["b", "a"],
      }),
    );
  });
});
