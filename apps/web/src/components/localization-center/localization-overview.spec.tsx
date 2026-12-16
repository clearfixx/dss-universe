import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LocalizationOverview } from "./localization-overview";
import { flagAssetFor, LanguageFlag } from "./language-flag";
import { summarizeLanguages } from "@/features/localization-center/localization-overview-model";
import type { LanguageView } from "@/features/localization-center/localization-center-model";

const COUNTS = {
  languageTotal: 3,
  activeLanguageTotal: 2,
  liveKeyTotal: 10,
  retiredKeyTotal: 2,
  systemKeyTotal: 8,
  customKeyTotal: 2,
};

function language(code: string, overrides: Partial<LanguageView> = {}): LanguageView {
  return {
    id: `id-${code}`,
    generationId: `gen-${code}`,
    code,
    name: `Name ${code}`,
    isActive: true,
    isPrimary: false,
    version: 1,
    updatedAt: "2026-12-16T00:00:00.000Z",
    coverage: { totalKeys: 10, fresh: 4, stale: 1, missing: 5 },
    ...overrides,
  };
}

describe("LocalizationOverview", () => {
  it("shows real counts and marks the Ukrainian source as the source", () => {
    const languages = [
      language("uk", { isPrimary: true, name: "Українська", coverage: { totalKeys: 10, fresh: 0, stale: 0, missing: 0 } }),
      language("en"),
    ];
    render(<LocalizationOverview counts={COUNTS} summary={summarizeLanguages(languages)} />);
    expect(screen.getByText("Живі ключі").parentElement).toHaveTextContent("10");
    expect(screen.getByText(/Джерело: Українська/)).toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: /Українська/ })).toBeNull();
    const bar = screen.getByRole("progressbar", { name: "Покриття: Name en" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
  });

  it("shows a dash, not 0%, for a language without keys", () => {
    const summary = summarizeLanguages([
      language("fr", { coverage: { totalKeys: 0, fresh: 0, stale: 0, missing: 0 } }),
    ]);
    render(<LocalizationOverview counts={COUNTS} summary={summary} />);
    expect(screen.getByText("Немає ключів для розрахунку")).toBeInTheDocument();
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("keeps the AI placeholder disabled and labelled Soon", () => {
    render(<LocalizationOverview counts={COUNTS} summary={summarizeLanguages([])} />);
    const section = screen.getByRole("region", { name: "AI-переклад" });
    const button = within(section).getByRole("button", { name: "Почати" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "Скоро");
  });

  it("does not invent activity data and states the chart is not connected", () => {
    render(<LocalizationOverview counts={COUNTS} summary={summarizeLanguages([])} />);
    expect(screen.getByText(/Графік активності ще не підключено/)).toBeInTheDocument();
  });

  it("states that editorial coverage is unavailable instead of showing zero", () => {
    render(<LocalizationOverview counts={COUNTS} summary={summarizeLanguages([])} />);
    expect(screen.getByText(/Редакторське покриття недоступне/)).toBeInTheDocument();
  });
});

describe("language flags", () => {
  it("maps only explicit locales to their SVG flag", () => {
    expect(flagAssetFor("uk")).toBe("/localization/flags/uk.svg");
    expect(flagAssetFor("EN")).toBe("/localization/flags/en.svg");
    expect(flagAssetFor("sv")).toBeNull();
  });

  it("renders a neutral globe for an unknown locale", () => {
    const { container } = render(<LanguageFlag code="sv" />);
    expect(container.querySelector("span")?.getAttribute("style")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
