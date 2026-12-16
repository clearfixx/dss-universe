import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...rest }: { href: string; children: React.ReactNode; onClick?: (e: React.MouseEvent) => void }) => (
    <a href={href} onClick={onClick} {...rest}>{children}</a>
  ),
}));

import { DirtyGuardProvider, GuardedLink, useReportDirty } from "./dirty-guard";

function Dirty({ on }: { on: boolean }) {
  useReportDirty(on);
  return null;
}

describe("unsaved-changes guard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks before leaving when the editor has unsaved changes and stays when declined", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <DirtyGuardProvider>
        <Dirty on />
        <GuardedLink href="/next">Інший ключ</GuardedLink>
      </DirtyGuardProvider>,
    );
    const link = screen.getByRole("link", { name: "Інший ключ" });
    const notPrevented = fireEvent.click(link);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(notPrevented).toBe(false);
  });

  it("does not ask when there is nothing unsaved", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <DirtyGuardProvider>
        <Dirty on={false} />
        <GuardedLink href="/next">Інший ключ</GuardedLink>
      </DirtyGuardProvider>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Інший ключ" }));
    expect(confirm).not.toHaveBeenCalled();
  });
});
