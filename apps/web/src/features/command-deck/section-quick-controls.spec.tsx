/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/section-quick-controls.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the audience levels, the lock confirmation and the badges.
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
vi.mock("./section-quick-actions", () => ({
  loadSectionAudience: vi.fn(),
  setSectionAudience: vi.fn(),
  setSectionReadOnly: vi.fn(),
}));

import { ForumSectionBadges } from "@/features/forum/forum-section-badges";

import { audienceLevel, withAudience } from "./section-access-model";
import {
  loadSectionAudience,
  setSectionAudience,
  setSectionReadOnly,
} from "./section-quick-actions";
import { SectionQuickControls } from "./section-quick-controls";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const row = (
  role: "GUEST" | "MEMBER" | "CONTRIBUTOR" | "MODERATOR" | "ADMIN",
  change = {},
) => ({
  role,
  view: true,
  read: true,
  createTopics: role !== "GUEST",
  reply: role !== "GUEST",
  editOwn: role !== "GUEST",
  deleteOwn: false,
  moderate: role === "ADMIN",
  ...change,
});
const defaults = (
  ["GUEST", "MEMBER", "CONTRIBUTOR", "MODERATOR", "ADMIN"] as const
).map((role) => row(role));

describe("section audience", () => {
  it("hides the section below the chosen level", () => {
    const team = withAudience(defaults, "MODERATOR");
    expect(audienceLevel(team)).toBe("MODERATOR");
    expect(team.filter(({ view }) => view).map(({ role }) => role)).toEqual([
      "MODERATOR",
      "ADMIN",
    ]);
    expect(team[1]).toMatchObject({ read: false, reply: false });
  });

  it("keeps the rights of rows that still see it", () => {
    const quiet = defaults.map((item) =>
      item.role === "CONTRIBUTOR" ? { ...item, reply: false } : item,
    );
    expect(withAudience(quiet, "CONTRIBUTOR")[2]).toMatchObject({
      view: true,
      reply: false,
    });
  });

  it("lets roles back in with default rights and mute guests", () => {
    const opened = withAudience(
      withAudience(defaults, "MODERATOR"),
      "GUEST",
    );
    expect(opened[0]).toMatchObject({ view: true, reply: false });
    expect(opened[1]).toMatchObject({ view: true, reply: true });
    expect(audienceLevel(opened)).toBe("GUEST");
  });
});

describe("SectionQuickControls", () => {
  it("saves the chosen audience", async () => {
    vi.mocked(loadSectionAudience).mockResolvedValue("GUEST");
    vi.mocked(setSectionAudience).mockResolvedValue({ ok: true });
    render(<SectionQuickControls forumId="f1" title="FE" readOnly={false} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Доступ до форуму «FE»" }),
    );
    fireEvent.click(
      await screen.findByRole("radio", { name: "Лише команда" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    await waitFor(() =>
      expect(setSectionAudience).toHaveBeenCalledWith("f1", "MODERATOR"),
    );
  });

  it("asks before changing read-only", async () => {
    vi.mocked(setSectionReadOnly).mockResolvedValue({ ok: true });
    render(<SectionQuickControls forumId="f1" title="FE" readOnly={false} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Лише читання у форумі «FE»" }),
    );
    expect(setSectionReadOnly).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Увімкнути" }));
    await waitFor(() =>
      expect(setSectionReadOnly).toHaveBeenCalledWith("f1", true),
    );
  });
});

describe("ForumSectionBadges", () => {
  it("marks read-only only when both topics and replies are off", () => {
    const { rerender, container } = render(
      <ForumSectionBadges
        section={{ allowTopics: false, allowReplies: true }}
      />,
    );
    expect(container.textContent).toBe("");
    rerender(
      <ForumSectionBadges
        section={{ allowTopics: false, allowReplies: false, teamOnly: true }}
      />,
    );
    expect(screen.getByText("лише читання")).toBeTruthy();
    expect(screen.getByText("для команди")).toBeTruthy();
  });
});
