/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-profile-roles.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the profile card of forum duties and the moderator line.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ForumProfileRoles } from "./forum-profile-roles";
import { ForumModeratorLine } from "./forum-section-list";

describe("forum duties", () => {
  it("lists moderated sections and curated topics with links", () => {
    render(
      <ForumProfileRoles
        roles={{
          sections: [{ id: "f1", title: "Новини", category: false }],
          topics: [{ id: "t1", title: "Правила" }],
        }}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Новини" }).getAttribute("href"),
    ).toBe("/community/forum/f1");
    expect(
      screen.getByRole("link", { name: "Правила" }).getAttribute("href"),
    ).toBe("/community/forum/topics/t1");
  });

  it("shows no card without duties and says when nobody moderates", () => {
    const { container } = render(
      <ForumProfileRoles roles={{ sections: [], topics: [] }} />,
    );
    expect(container.childElementCount).toBe(0);
    render(<ForumModeratorLine members={[]} emptyText="Модераторів немає" />);
    expect(screen.getByText("Модераторів немає")).toBeTruthy();
  });
});
