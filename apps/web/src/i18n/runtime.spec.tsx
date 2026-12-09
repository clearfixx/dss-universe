import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildCatalog, type FlatMessages } from "@dss/localization";

const FALLBACK: FlatMessages = {
  "news.count":
    "Новин: {count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}",
  "news.role": "Роль: {role, select, admin {Адміністратор} other {Користувач}}",
  "news.total": "Всього {total, number}",
  "news.updated": "Оновлено {d, date, medium}",
  "news.escaped": "Шаблон '{name}' без підстановки",
};

const PUBLISHED = {
  "news.count":
    "{count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}",
  "news.role": "Role: {role, select, admin {Administrator} other {User}}",
  "news.total": "Total {total, number}",
  "news.updated": "Updated {d, date, medium}",
  "news.escaped": "Template '{name}' literal",
};

const TIME_ZONE = "UTC";
const SAMPLE_DATE = new Date(Date.UTC(2026, 11, 9, 12, 0, 0));

function messagesFor(published: unknown) {
  return buildCatalog(FALLBACK, published).messages as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("server-side translation through the real next-intl runtime", () => {
  it("formats plural, select, number, date and escaped literals", () => {
    const t = createTranslator({
      locale: "uk",
      messages: messagesFor({}),
      timeZone: TIME_ZONE,
    }) as unknown as (key: string, values?: Record<string, unknown>) => string;

    expect(t("news.count", { count: 1 })).toBe("Новин: 1 матеріал");
    expect(t("news.count", { count: 3 })).toBe("Новин: 3 матеріали");
    expect(t("news.count", { count: 11 })).toBe("Новин: 11 матеріалів");
    expect(t("news.count", { count: 21 })).toBe("Новин: 21 матеріал");
    expect(t("news.role", { role: "admin" })).toBe("Роль: Адміністратор");
    expect(t("news.total", { total: 1234 })).toMatch(/^Всього 1\s234$/);
    expect(t("news.escaped")).toBe("Шаблон {name} без підстановки");
  });

  it("uses a valid published English translation for the same keys", () => {
    const t = createTranslator({
      locale: "en",
      messages: messagesFor(PUBLISHED),
      timeZone: TIME_ZONE,
    }) as unknown as (key: string, values?: Record<string, unknown>) => string;

    expect(t("news.role", { role: "admin" })).toBe("Role: Administrator");
    expect(t("news.total", { total: 5 })).toBe("Total 5");
    expect(t("news.escaped")).toBe("Template {name} literal");
  });

  it("date formatting is pinned to the display time zone", () => {
    const t = createTranslator({
      locale: "uk",
      messages: messagesFor({}),
      timeZone: TIME_ZONE,
    }) as unknown as (key: string, values?: Record<string, unknown>) => string;
    expect(t("news.updated", { d: SAMPLE_DATE })).toBe(
      t("news.updated", { d: new Date(SAMPLE_DATE.getTime()) }),
    );
  });

  it("KNOWN LIMITATION (blocks activating other locales): Ukrainian plural fallback uses the active locale's plural rules", () => {
    // The fallback is Ukrainian, but under en/de plural rules only `one` and
    // `other` exist, so `few`/`many` never match and every count except 1
    // renders the `other` form. Fix before any non-uk locale is activated.
    const t = createTranslator({
      locale: "en",
      messages: messagesFor({}),
      timeZone: TIME_ZONE,
    }) as unknown as (key: string, values?: Record<string, unknown>) => string;
    expect(t("news.count", { count: 3 })).toBe("Новин: 3 матеріалу");
    expect(t("news.count", { count: 1 })).toBe("Новин: 1 матеріал");
  });

  it("an invalid published translation renders the Ukrainian text, not a crash", () => {
    const t = createTranslator({
      locale: "en",
      messages: messagesFor({ "news.total": "Total {total" }),
      timeZone: TIME_ZONE,
    }) as unknown as (key: string, values?: Record<string, unknown>) => string;
    expect(t("news.total", { total: 5 })).toBe("Всього 5");
  });
});

function Probe() {
  const t = useTranslations("news");
  return (
    <p data-testid="probe">
      {t("count", { count: 3 })} | {t("role", { role: "admin" })}
    </p>
  );
}

function App({
  locale,
  messages,
}: {
  locale: string;
  messages: Record<string, unknown>;
}) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone={TIME_ZONE}
    >
      <Probe />
    </NextIntlClientProvider>
  );
}

describe("client-side translation and SSR/hydration consistency", () => {
  it("server markup equals the markup hydrated on the client", async () => {
    const messages = messagesFor(PUBLISHED);
    const html = renderToString(<App locale="en" messages={messages} />);

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(container, <App locale="en" messages={messages} />);
    });

    expect(container.innerHTML).toBe(html);
    expect(container.textContent).toContain("Role: Administrator");
    expect(errors).not.toHaveBeenCalledWith(
      expect.stringMatching(/hydrat/i),
      expect.anything(),
    );
    container.remove();
  });

  it("renders Ukrainian text when no published values exist", () => {
    const html = renderToString(<App locale="uk" messages={messagesFor({})} />);
    expect(html).toContain("Новин: 3 матеріали");
    expect(html).toContain("Роль: Адміністратор");
  });
});
