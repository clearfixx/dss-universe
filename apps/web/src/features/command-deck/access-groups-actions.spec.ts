import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  revalidate: vi.fn(),
  cookies: vi.fn(),
  headers: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/api-client", () => ({ apiClient: mocks.api }));
vi.mock("@/features/admin-elevation/admin-context", () => ({
  adminMutationHeaders: mocks.headers,
}));

import {
  createAccessGroup,
  grantAccessMembership,
  revokeAccessMembership,
} from "./access-groups-actions";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookies.mockResolvedValue({ get: () => ({ value: "session" }) });
  mocks.api.mockResolvedValue({ id: "group-id" });
  mocks.headers.mockResolvedValue({
    authorization: "Bearer session",
    "x-dss-admin-csrf": "csrf-token",
  });
});

describe("access group actions", () => {
  it("rejects invalid group metadata before the API call", async () => {
    const result = await createAccessGroup({
      key: "Invalid Key",
      displayName: "Guardians",
      guardian: true,
    });
    expect(result.ok).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("does not call IAM without a session", async () => {
    mocks.cookies.mockResolvedValue({ get: () => undefined });
    const result = await createAccessGroup({
      key: "research-guardians",
      displayName: "Research Guardians",
      guardian: true,
    });
    expect(result.ok).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("sends the closed Guardian capability through IAM", async () => {
    const result = await createAccessGroup({
      key: "research-guardians",
      displayName: "Research Guardians",
      guardian: true,
    });
    expect(result.ok).toBe(true);
    expect(mocks.api).toHaveBeenCalledWith(
      "/iam/access-groups",
      expect.objectContaining({
        method: "POST",
        headers: {
          authorization: "Bearer session",
          "x-dss-admin-csrf": "csrf-token",
        },
        body: JSON.stringify({
          key: "research-guardians",
          displayName: "Research Guardians",
          capabilities: ["KNOWLEDGE_FORGE_GUARDIAN"],
        }),
      }),
    );
  });

  it("requires an attributable reason before revocation", async () => {
    const result = await revokeAccessMembership("membership-id", "   ");
    expect(result.ok).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("rejects a malformed subject ID before granting membership", async () => {
    const result = await grantAccessMembership({
      groupId: "group-id",
      subjectId: "not-an-id",
    });
    expect(result.ok).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
});
