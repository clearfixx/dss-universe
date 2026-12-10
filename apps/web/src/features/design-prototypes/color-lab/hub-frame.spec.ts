import { describe, expect, it } from "vitest";

import { adoptFrameSheet } from "./hub-frame";

/** Mirrors the browser rule: a constructed sheet may only be adopted by the document it was constructed for. */
function frame() {
  let current: object;
  class Sheet {
    readonly owner = current;
    css = "";
    replaceSync(css: string) { this.css = css; }
  }
  const view = { CSSStyleSheet: Sheet } as unknown as Window;
  const newDocument = () => {
    let adopted: Sheet[] = [];
    const doc = {
      get adoptedStyleSheets() { return adopted; },
      set adoptedStyleSheets(next: Sheet[]) {
        if (next.some((sheet) => sheet.owner !== doc)) throw new Error("NotAllowedError");
        adopted = next;
      },
    };
    current = doc;
    return doc as unknown as Document;
  };
  return { view, newDocument };
}

describe("adoptFrameSheet", () => {
  it("reuses one sheet while the frame keeps its document", () => {
    const { view, newDocument } = frame();
    const doc = newDocument();
    const first = adoptFrameSheet(view, doc, null, "a{}");
    const second = adoptFrameSheet(view, doc, first, "b{}");
    expect(second.sheet).toBe(first.sheet);
    expect(doc.adoptedStyleSheets).toHaveLength(1);
  });
  it("builds a new sheet when the same window gets a new document", () => {
    const { view, newDocument } = frame();
    const blank = adoptFrameSheet(view, newDocument(), null, "a{}");
    const loaded = newDocument();
    const next = adoptFrameSheet(view, loaded, blank, "a{}");
    expect(next.sheet).not.toBe(blank.sheet);
    expect(loaded.adoptedStyleSheets).toEqual([next.sheet]);
  });
});
