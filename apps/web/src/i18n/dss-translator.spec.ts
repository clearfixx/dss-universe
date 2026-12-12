// @vitest-environment node
import { describe, expect, it } from "vitest";

import { buildDssPayload, createDssTranslator } from "./dss-translator";

const TIME_ZONE = "UTC";
const SAMPLE_DATE = new Date(Date.UTC(2026, 11, 9, 12, 0, 0));

const UK_COUNT =
  "Новин: {count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}";
const EN_ROLE = "Role: {role, select, admin {Administrator} other {User}}";

describe("locale-aware translator", () => {
  it("formats a Ukrainian fallback with Ukrainian plural rules inside an English page", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: { "news.count": UK_COUNT },
      sources: { "news.count": "uk" },
    });
    const { t } = createDssTranslator(payload);
    expect(t("news.count", { count: 1 })).toBe("Новин: 1 матеріал");
    expect(t("news.count", { count: 3 })).toBe("Новин: 3 матеріали");
    expect(t("news.count", { count: 11 })).toBe("Новин: 11 матеріалів");
    expect(t("news.count", { count: 21 })).toBe("Новин: 21 матеріал");
  });

  it("formats an English message with English rules and keeps the interface locale", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: {
        "news.role": EN_ROLE,
        "news.count": UK_COUNT,
      },
      sources: { "news.role": "en", "news.count": "uk" },
    });
    expect(payload.locale).toBe("en");
    const { t } = createDssTranslator(payload);
    expect(t("news.role", { role: "admin" })).toBe("Role: Administrator");
    expect(t("news.count", { count: 3 })).toBe("Новин: 3 матеріали");
  });

  it("applies the same rules for the namespace scope", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: { "news.count": UK_COUNT },
      sources: { "news.count": "uk" },
    });
    const scoped = createDssTranslator(payload).scope("news");
    expect(scoped("count", { count: 3 })).toBe("Новин: 3 матеріали");
  });

  it("formats numbers and dates in UTC", () => {
    const payload = buildDssPayload("uk", TIME_ZONE, {
      messages: {
        "news.updated": "Оновлено {d, date, medium}",
        "news.total": "Всього {total, number}",
      },
      sources: { "news.updated": "uk", "news.total": "uk" },
    });
    const { t } = createDssTranslator(payload);
    expect(t("news.updated", { d: SAMPLE_DATE })).toBe(
      t("news.updated", { d: new Date(SAMPLE_DATE.getTime()) }),
    );
    expect(t("news.total", { total: 1234 })).toMatch(/^Всього 1\s234$/);
  });

  it("returns the key for a key with no source instead of throwing", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: {},
      sources: {},
    });
    expect(createDssTranslator(payload).t("missing.key")).toBe("missing.key");
  });

  it("reuses translators per source locale (no catalog duplication in the payload)", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: { "news.count": UK_COUNT, "news.role": EN_ROLE },
      sources: { "news.count": "uk", "news.role": "en" },
    });
    expect(Object.keys(payload.partitions).sort()).toEqual(["en", "uk"]);
    expect(payload.partitions.uk).toEqual({ news: { count: UK_COUNT } });
    expect(payload.partitions.en).toEqual({ news: { role: EN_ROLE } });
  });

  it("drops a key that cannot be nested instead of throwing during render", () => {
    const payload = buildDssPayload("en", TIME_ZONE, {
      messages: { x: "a", "x.y": "b" },
      sources: { x: "uk", "x.y": "uk" },
    });
    const { t } = createDssTranslator(payload);
    expect(t("x")).toBe("a");
    expect(t("x.y")).toBe("x.y");
  });
});
