// @vitest-environment node
import { describe, expect, it } from "vitest";

import { nestMessagesSafely } from "./message-tree";

describe("nestMessagesSafely", () => {
  it("nests dotted keys", () => {
    const { tree, accepted, skipped } = nestMessagesSafely({
      "news.title": "A",
      "news.count": "B",
    });
    expect(tree).toEqual({ news: { title: "A", count: "B" } });
    expect(accepted.sort()).toEqual(["news.count", "news.title"]);
    expect(skipped).toEqual([]);
  });

  it("skips a longer key that passes through a leaf, deterministically", () => {
    const first = nestMessagesSafely({ a: "leaf", "a.b": "child" });
    const second = nestMessagesSafely({ "a.b": "child", a: "leaf" });
    expect(first.tree).toEqual({ a: "leaf" });
    expect(second.tree).toEqual({ a: "leaf" });
    expect(first.skipped).toEqual(["a.b"]);
  });

  it("never throws on a key that collides with an existing namespace", () => {
    expect(() =>
      nestMessagesSafely({ "x.y": "1", "x.y.z": "2" }),
    ).not.toThrow();
    expect(nestMessagesSafely({ "x.y": "1", "x.y.z": "2" }).skipped).toEqual([
      "x.y.z",
    ]);
  });

  it("refuses reserved segments such as __proto__, constructor and prototype", () => {
    const { tree, skipped } = nestMessagesSafely({
      "__proto__.polluted": "x",
      "constructor.x": "y",
    });
    expect(skipped.sort()).toEqual(["__proto__.polluted", "constructor.x"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(tree)).toBe(Object.prototype);
    expect(Object.keys(tree)).toEqual([]);
  });

  it("skips empty path segments and non-string values", () => {
    const { skipped } = nestMessagesSafely({
      "a..b": "x",
      ".a": "y",
      c: 1 as unknown as string,
    });
    expect(skipped.sort()).toEqual([".a", "a..b", "c"]);
  });
});
