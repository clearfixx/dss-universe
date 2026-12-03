import { describe, expect, it } from "vitest";

import { sanitizePastedHtml } from "./editor-paste";

describe("sanitizePastedHtml", () => {
  it("keeps text and links while removing presentation", () => {
    const html = sanitizePastedHtml(
      '<p style="color: rgb(0,0,0)" class="x"><u>Текст</u> <span style="font-size:13px">і</span> <a href="https://example.com">посилання</a></p>',
    );
    expect(html).toBe('<p>Текст і <a href="https://example.com">посилання</a></p>');
  });

  it("drops scripts", () => {
    expect(sanitizePastedHtml("<p>ok</p><script>alert(1)</script>")).toBe("<p>ok</p>");
  });
});
