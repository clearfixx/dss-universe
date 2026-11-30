/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-community-pulse.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies the members block and the presence signal.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PresenceBeacon } from "@/features/presence/presence-beacon";

import { ForumCommunityPulse, unnamedSummary } from "./forum-community-pulse";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const empty = {
  totalOnline: 0,
  onlineMembers: 0,
  onlineGuests: 0,
  online: [],
  record: null,
  newestMember: null,
  birthdays: [],
};

describe("ForumCommunityPulse", () => {
  it("says so when nobody celebrates today", () => {
    render(<ForumCommunityPulse pulse={empty} />);
    expect(
      screen.getByText("Сьогодні день народження не відмічає ніхто."),
    ).toBeTruthy();
    expect(screen.getByText("Зараз нікого немає.")).toBeTruthy();
  });

  it("names people with the record and the newest member", () => {
    const person = (id: string, role: "ADMIN" | "MEMBER") => ({
      id,
      username: id,
      displayName: null,
      role,
    });
    render(
      <ForumCommunityPulse
        pulse={{
          totalOnline: 5,
          onlineMembers: 3,
          onlineGuests: 2,
          online: [person("irina", "ADMIN")],
          record: { count: 3410, reachedAt: "2026-03-14T10:00:00.000Z" },
          newestMember: person("yaroslav", "MEMBER"),
          birthdays: [person("olena", "MEMBER")],
        }}
      />,
    );
    expect(
      screen.getByRole("link", { name: "irina" }).getAttribute("href"),
    ).toBe("/profile/irina");
    expect(screen.getByText(/та ще 2 учасники і 2 гості/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "yaroslav" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "olena" })).toBeTruthy();
    expect(screen.getByText(/14 бер/)).toBeTruthy();
  });

  it("counts the unnamed without a leading «та ще» when nobody is named", () => {
    expect(unnamedSummary(0, 1, 0)).toBe("1 гість");
    expect(unnamedSummary(2, 0, 2)).toBe("");
  });
});

describe("PresenceBeacon", () => {
  it("signals once on arrival", () => {
    const request = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal("fetch", request);
    render(<PresenceBeacon />);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/presence", {
      method: "POST",
      keepalive: true,
    });
  });
});
