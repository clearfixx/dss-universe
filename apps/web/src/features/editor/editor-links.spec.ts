import { describe, expect, it } from "vitest";

import { goHref, linkHrefFromInput, LINK_REMOVED_TEXT } from "./editor-links";

describe("News link rules", () => {
  it("sends external addresses through /go", () => {
    expect(linkHrefFromInput("https://example.com/a?b=c")).toBe(
      "/go?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3Dc",
    );
    expect(goHref("https://x.test")).toBe("/go?url=https%3A%2F%2Fx.test");
  });

  it("adds https to bare www addresses", () => {
    expect(linkHrefFromInput("www.example.com")).toBe(
      goHref("https://www.example.com"),
    );
  });

  it("keeps site paths and refuses unsafe or empty input", () => {
    expect(linkHrefFromInput("/news/uk/slug")).toBe("/news/uk/slug");
    expect(linkHrefFromInput("javascript:alert(1)")).toBeNull();
    expect(linkHrefFromInput("   ")).toBeNull();
  });

  it("uses the agreed removal notice", () => {
    expect(LINK_REMOVED_TEXT).toBe("[посилання видалене]");
  });
});
