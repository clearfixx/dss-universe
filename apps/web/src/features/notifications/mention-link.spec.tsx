import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { markMentionRead } from "./mention-actions";
import { MentionLink } from "./mention-link";

vi.mock("./mention-actions", () => ({ markMentionRead: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("MentionLink", () => {
  it("leads to the post and marks an unread mention when opened", () => {
    render(
      <MentionLink id="n1" postId="p1" unread>
        Відкрити
      </MentionLink>,
    );
    const link = screen.getByRole("link", { name: "Відкрити" });
    expect(link).toHaveAttribute("href", "/community/forum/posts/p1");
    expect(markMentionRead).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(markMentionRead).toHaveBeenCalledWith("n1");
  });

  it("leaves a read mention alone", () => {
    render(
      <MentionLink id="n1" postId="p1" unread={false}>
        Відкрити
      </MentionLink>,
    );
    fireEvent.click(screen.getByRole("link"));
    expect(markMentionRead).not.toHaveBeenCalled();
  });
});
