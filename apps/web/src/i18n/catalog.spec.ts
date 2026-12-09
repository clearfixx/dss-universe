import { describe, expect, it } from "vitest";

import { buildCatalog, unflattenMessages } from "./catalog";
import fallbackMessages from "./messages/uk.json";
import { isValidMessageKey } from "./message-keys";

const FALLBACK: Record<string, string> = {
  "auth.login.submit": "Увійти до акаунта",
  "auth.greeting": "Привіт, {name}",
};

describe("buildCatalog", () => {
  it("keeps the Ukrainian fallback when nothing is published", () => {
    const { messages, rejected } = buildCatalog(FALLBACK, {});
    expect(messages).toEqual({
      auth: {
        login: { submit: "Увійти до акаунта" },
        greeting: "Привіт, {name}",
      },
    });
    expect(rejected).toEqual([]);
  });

  it("uses a valid published translation", () => {
    const { messages } = buildCatalog(FALLBACK, {
      "auth.login.submit": "Sign in",
      "auth.greeting": "Hi, {name}",
    });
    expect(messages).toMatchObject({
      auth: { login: { submit: "Sign in" }, greeting: "Hi, {name}" },
    });
  });

  it("ignores a published value that fails ICU validation, keeps the rest", () => {
    const { messages, rejected } = buildCatalog(FALLBACK, {
      "auth.login.submit": "Sign in",
      "auth.greeting": "Hi there",
    });
    expect(messages).toMatchObject({
      auth: { login: { submit: "Sign in" }, greeting: "Привіт, {name}" },
    });
    expect(rejected.map((item) => item.key)).toEqual(["auth.greeting"]);
  });

  it("ignores blank and non-string published values", () => {
    const { messages, rejected } = buildCatalog(FALLBACK, {
      "auth.login.submit": "   ",
      "auth.greeting": 42,
    });
    expect(messages).toMatchObject({
      auth: {
        login: { submit: "Увійти до акаунта" },
        greeting: "Привіт, {name}",
      },
    });
    expect(rejected).toHaveLength(2);
  });

  it("ignores published keys that are not in the bundled registry", () => {
    const { messages } = buildCatalog(FALLBACK, { "unknown.key": "x" });
    expect(messages).not.toHaveProperty("unknown");
    expect(Object.keys(messages)).toEqual(["auth"]);
  });

  it("does not read inherited published properties", () => {
    const published = Object.create({ "auth.login.submit": "Inherited" });
    const { messages } = buildCatalog(FALLBACK, published);
    expect(messages).toMatchObject({
      auth: { login: { submit: "Увійти до акаунта" } },
    });
  });

  it("does not pollute the prototype through published keys", () => {
    const published = JSON.parse('{"__proto__": {"polluted": "yes"}}');
    buildCatalog(FALLBACK, published);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });

  it("accepts a non-object published payload without throwing", () => {
    expect(() => buildCatalog(FALLBACK, null)).not.toThrow();
    expect(() => buildCatalog(FALLBACK, "text")).not.toThrow();
    expect(() => buildCatalog(FALLBACK, ["x"])).not.toThrow();
  });
});

describe("unflattenMessages", () => {
  it("nests normal dotted keys", () => {
    expect(
      unflattenMessages({ "auth.login.submit": "A", "auth.x": "B" }),
    ).toEqual({ auth: { login: { submit: "A" }, x: "B" } });
  });

  it("rejects a message that collides with a namespace in either order", () => {
    expect(() => unflattenMessages({ a: "1", "a.b": "2" })).toThrow(/conflict/);
    expect(() => unflattenMessages({ "a.b": "2", a: "1" })).toThrow(/conflict/);
  });

  it("rejects prototype-sensitive keys", () => {
    expect(() => unflattenMessages({ "__proto__.x": "1" })).toThrow(/Invalid/);
    expect(() => unflattenMessages({ "constructor.x": "1" })).toThrow(
      /Invalid/,
    );
    expect(() => unflattenMessages({ "a.prototype": "1" })).toThrow(/Invalid/);
  });

  it("rejects non-string runtime values", () => {
    expect(() => unflattenMessages({ a: 1 as unknown as string })).toThrow(
      /must be a string/,
    );
  });
});

describe("isValidMessageKey", () => {
  it.each(["auth.login.submit", "locale.default.badge", "a", "navNews2"])(
    "accepts %s",
    (key) => {
      expect(isValidMessageKey(key)).toBe(true);
    },
  );

  it.each([
    "",
    "a..b",
    ".a",
    "a.",
    "A.b",
    "a-b",
    "a b",
    "1a",
    "__proto__",
    "a.constructor",
    "prototype",
    "a.b.c.d.e.f.g.h.i",
    42,
    null,
  ])("rejects %j", (key) => {
    expect(isValidMessageKey(key)).toBe(false);
  });
});

describe("bundled Ukrainian fallback", () => {
  it("has only valid keys and builds without collisions", () => {
    for (const key of Object.keys(fallbackMessages)) {
      expect(isValidMessageKey(key)).toBe(true);
    }
    expect(() => unflattenMessages(fallbackMessages)).not.toThrow();
  });

  it("contains only valid ICU source messages", async () => {
    const { validateSourceMessage } = await import("./icu");
    for (const text of Object.values(fallbackMessages)) {
      expect(validateSourceMessage(text)).toEqual({ ok: true });
    }
  });
});
