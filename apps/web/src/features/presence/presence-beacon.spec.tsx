import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { isPrototypePreviewPath, PRESENCE_INTERVAL_MS, PresenceBeacon } from "./presence-beacon";

const PREVIEW = "/command-deck/design/prototypes/workspace-smoke/preview";

let fetchMock: ReturnType<typeof vi.fn>;
const frameAs = (framed: boolean) => Object.defineProperty(window, "top", { configurable: true, value: framed ? ({} as Window) : window.self });

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  frameAs(false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PresenceBeacon", () => {
  it.each([
    ["a regular production page", "/community", false],
    ["a production page inside an iframe", "/community", true],
    ["the Design Studio catalog", "/command-deck/design/prototypes", false],
    ["the Design Studio viewer", "/command-deck/design/prototypes/workspace-smoke", false],
    ["a similar but different route", "/command-deck/design/prototypes/workspace-smoke/preview/extra", false],
    ["another module's preview route", "/community/prototypes/workspace-smoke/preview", true],
    ["a route that only starts like the preview", "/command-deck/design/prototypes/workspace-smoke/previewer", false],
  ])("sends presence on %s", (_name, path, framed) => {
    nav.pathname = path;
    frameAs(framed);
    render(<PresenceBeacon />);
    expect(fetchMock).toHaveBeenCalledWith("/presence", { method: "POST", keepalive: true });
  });

  it.each([
    ["the prototype preview inside an iframe", PREVIEW, true],
    ["the standalone prototype preview", PREVIEW, false],
    ["the standalone preview with a trailing slash", `${PREVIEW}/`, false],
  ])("does not send presence from %s, not even on later ticks", (_name, path, framed) => {
    nav.pathname = path;
    frameAs(framed);
    render(<PresenceBeacon />);
    vi.advanceTimersByTime(PRESENCE_INTERVAL_MS * 3);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the interval and removes its timer and listener on unmount", () => {
    nav.pathname = "/community";
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const clear = vi.spyOn(window, "clearInterval");
    const { unmount } = render(<PresenceBeacon />);
    expect(add).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    unmount();
    expect(remove).toHaveBeenCalledWith("visibilitychange", add.mock.calls.find((call) => call[0] === "visibilitychange")![1]);
    expect(clear).toHaveBeenCalled();
    fetchMock.mockClear();
    vi.advanceTimersByTime(PRESENCE_INTERVAL_MS * 2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("repeats on the production interval", () => {
    nav.pathname = "/community";
    render(<PresenceBeacon />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(PRESENCE_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("matches only the exact preview route shape", () => {
    expect(isPrototypePreviewPath(PREVIEW)).toBe(true);
    for (const path of ["/", "", null, undefined, "/command-deck/design/prototypes", "/command-deck/design/prototypes/a/b/preview", "/command-deck/design/ui-kit"]) {
      expect(isPrototypePreviewPath(path)).toBe(false);
    }
  });
});
