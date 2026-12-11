import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  groups: vi.fn(),
  group: vi.fn(),
  memberships: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/auth/admin-access", () => ({
  loadAdminCommandDeckAccess: mocks.access,
}));
vi.mock("@/features/command-deck/access-groups-data", () => ({
  loadAccessGroups: mocks.groups,
  loadAccessGroup: mocks.group,
  loadAccessMemberships: mocks.memberships,
}));
vi.mock("@/features/command-deck/access-groups-manager", () => ({
  AccessGroupsManager: () => createElement("div", null, "GROUP_MANAGER"),
}));
vi.mock("@/components/command-deck/command-deck-frame", () => ({
  CommandDeckFrame: ({ children }: { children: ReactNode }) =>
    createElement("main", null, children),
}));

import AccessGroupsPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.groups.mockResolvedValue([]);
  mocks.memberships.mockResolvedValue([]);
});

describe("access group administration route", () => {
  const props = { searchParams: Promise.resolve({}) };

  it("does not request groups without Command Deck access", async () => {
    mocks.access.mockResolvedValue(false);
    await expect(AccessGroupsPage(props)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.groups).not.toHaveBeenCalled();
  });

  it("hides the page when IAM denies permissions.manage", async () => {
    mocks.access.mockResolvedValue(true);
    mocks.groups.mockRejectedValue(new Error("API request failed: 403"));
    await expect(AccessGroupsPage(props)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders for a manager authorized by IAM", async () => {
    mocks.access.mockResolvedValue(true);
    const html = renderToStaticMarkup(await AccessGroupsPage(props));
    expect(html).toContain("GROUP_MANAGER");
  });
});
