import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn() }));

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
vi.mock("@/features/auth/admin-access", () => ({ loadAdminCommandDeckAccess: mocks.access }));
vi.mock("@/components/command-deck/command-deck-frame", () => ({ CommandDeckFrame: ({ children }: { children: ReactNode }) => createElement("main", null, children) }));
vi.mock("@/components/design/studio/prototype-runtime", () => ({
  PrototypeRuntime: (props: { id: string; scope: string; scenario: string }) => createElement("div", { "data-runtime": JSON.stringify(props) }, "RUNTIME"),
}));

import PrototypesPage from "./page";
import PrototypeViewerPage from "./[id]/page";
import PrototypePreviewPage from "./[id]/preview/page";

const args = (id: string, search: Record<string, string> = {}) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve(search) });

beforeEach(() => vi.clearAllMocks());

describe("Design Studio routes", () => {
  it.each([
    ["catalog", () => PrototypesPage()],
    ["viewer", () => PrototypeViewerPage(args("workspace-smoke"))],
    ["standalone preview", () => PrototypePreviewPage(args("workspace-smoke"))],
  ])("denies the %s without Command Deck access", async (_name, render) => {
    mocks.access.mockResolvedValue(false);
    await expect(render()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("checks access before even resolving an unknown id (no id probing)", async () => {
    mocks.access.mockResolvedValue(false);
    await expect(PrototypePreviewPage(args("does-not-exist"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.access).toHaveBeenCalledOnce();
  });

  it("renders the catalog for an allowed administrator", async () => {
    mocks.access.mockResolvedValue(true);
    expect(renderToStaticMarkup(await PrototypesPage())).toContain("Workspace Smoke Prototype");
  });

  it("renders the viewer for a known prototype and 404s for an unknown one", async () => {
    mocks.access.mockResolvedValue(true);
    expect(renderToStaticMarkup(await PrototypeViewerPage(args("workspace-smoke", { scope: "v1" })))).toContain("Workspace Smoke Prototype");
    await expect(PrototypeViewerPage(args("nope"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("passes only validated parameters to the preview runtime", async () => {
    mocks.access.mockResolvedValue(true);
    const html = renderToStaticMarkup(await PrototypePreviewPage(args("workspace-smoke", { scope: "kanagawa", scenario: "error" })));
    expect(html).toContain("&quot;scope&quot;:&quot;kanagawa&quot;");
    expect(html).toContain("&quot;scenario&quot;:&quot;error&quot;");
    const fallback = renderToStaticMarkup(await PrototypePreviewPage(args("workspace-smoke", { scope: "evil", scenario: "../../x" })));
    expect(fallback).toContain("&quot;scope&quot;:&quot;legacy&quot;");
    expect(fallback).toContain("&quot;scenario&quot;:&quot;default&quot;");
    await expect(PrototypePreviewPage(args("../secret"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
