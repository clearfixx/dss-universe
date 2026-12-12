// @vitest-environment node
import { describe, expect, it } from "vitest";

import { LocalizationMalformedError as MalformedSnapshotError } from "./localization-errors";

import {
  resolveMessages,
  validateCatalogSnapshot,
} from "./localization-snapshot";

const BADGE = "locale.default.badge";
const SWITCHER = "locale.switcher.label";

describe("validateCatalogSnapshot", () => {
  it("accepts a well-formed snapshot and returns a null-prototype dictionary", () => {
    const { snapshot, skipped } = validateCatalogSnapshot(
      {
        locale: "en",
        version: 3,
        messages: [{ key: BADGE, value: "Default" }],
      },
      "en",
    );
    expect(skipped).toBe(0);
    expect(snapshot).toMatchObject({ locale: "en", version: 3 });
    expect(Object.getPrototypeOf(snapshot.messages)).toBeNull();
    expect(snapshot.messages[BADGE]).toBe("Default");
  });

  it("rejects a snapshot for a different locale than requested", () => {
    expect(() =>
      validateCatalogSnapshot({ locale: "de", version: 1, messages: [] }, "en"),
    ).toThrow(MalformedSnapshotError);
  });

  it("rejects an invalid version", () => {
    for (const version of [0, -1, 1.5, "2", null]) {
      expect(() =>
        validateCatalogSnapshot({ locale: "en", version, messages: [] }, "en"),
      ).toThrow(/invalid-version/);
    }
  });

  it("rejects a structurally malformed response", () => {
    expect(() => validateCatalogSnapshot(null, "en")).toThrow(/malformed/);
    expect(() =>
      validateCatalogSnapshot({ locale: "en", version: 1, messages: {} }, "en"),
    ).toThrow(/malformed/);
  });

  it("rejects duplicate keys instead of choosing one", () => {
    expect(() =>
      validateCatalogSnapshot(
        {
          locale: "en",
          version: 1,
          messages: [
            { key: BADGE, value: "A" },
            { key: BADGE, value: "B" },
          ],
        },
        "en",
      ),
    ).toThrow(/duplicate-key/);
  });

  it("skips unsafe keys and invalid ICU without rejecting the snapshot", () => {
    const { snapshot, skipped } = validateCatalogSnapshot(
      {
        locale: "en",
        version: 1,
        messages: [
          { key: "__proto__", value: "x" },
          { key: "Bad Key", value: "x" },
          { key: BADGE, value: "Broken {" },
          { key: SWITCHER, value: "Language" },
        ],
      },
      "en",
    );
    expect(skipped).toBe(3);
    expect(Object.keys(snapshot.messages)).toEqual([SWITCHER]);
  });

  it("rejects markup in a message value", () => {
    const { skipped } = validateCatalogSnapshot(
      {
        locale: "en",
        version: 1,
        messages: [{ key: "custom.note", value: "<b>bold</b>" }],
      },
      "en",
    );
    expect(skipped).toBe(1);
  });
});

describe("resolveMessages priority", () => {
  const selected = {
    locale: "en",
    version: 1,
    messages: Object.assign(Object.create(null), { [BADGE]: "Default" }),
  };
  const ukPublished = {
    locale: "uk",
    version: 2,
    messages: Object.assign(Object.create(null), {
      [BADGE]: "Основна (опубліковано)",
    }),
  };

  it("uses the selected locale first, then published Ukrainian, then bundled", () => {
    const { messages, sources } = resolveMessages(selected, ukPublished);
    expect(messages[BADGE]).toBe("Default");
    expect(sources[BADGE]).toBe("en");
    expect(messages[SWITCHER]).toBe("Мова інтерфейсу");
    expect(sources[SWITCHER]).toBe("uk");
  });

  it("uses published Ukrainian when the selected locale has no value", () => {
    const { messages, sources } = resolveMessages(
      { locale: "en", version: 1, messages: Object.create(null) },
      ukPublished,
    );
    expect(messages[BADGE]).toBe("Основна (опубліковано)");
    expect(sources[BADGE]).toBe("uk");
  });

  it("falls back to the bundled source when nothing is published", () => {
    const { messages, sources } = resolveMessages(null, null);
    expect(messages[BADGE]).toBe("Основна");
    expect(sources[BADGE]).toBe("uk");
  });
});

describe("resolveMessages custom keys", () => {
  it("renders a published custom key that has no bundled source", () => {
    const uk = {
      locale: "uk",
      version: 2,
      messages: Object.assign(Object.create(null), {
        "custom.banner": "Банер",
      }),
    };
    const { messages, sources } = resolveMessages(null, uk);
    expect(messages["custom.banner"]).toBe("Банер");
    expect(sources["custom.banner"]).toBe("uk");
  });

  it("prefers the selected locale value for a custom key", () => {
    const en = {
      locale: "en",
      version: 1,
      messages: Object.assign(Object.create(null), {
        "custom.banner": "Banner",
      }),
    };
    const uk = {
      locale: "uk",
      version: 2,
      messages: Object.assign(Object.create(null), {
        "custom.banner": "Банер",
      }),
    };
    expect(resolveMessages(en, uk).messages["custom.banner"]).toBe("Banner");
  });
});
