import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Prototype from "./prototype";
import { localizationCenterMetadata } from "./metadata";
import { SCENARIO_IDS } from "./model";

describe("Localization Center prototype", () => {
  it("renders every declared scenario without throwing", () => {
    for (const id of SCENARIO_IDS) {
      const { unmount } = render(<Prototype scenario={id} />);
      // Open dialogs mark the page aria-hidden, so the heading is checked by selector, not by role.
      expect(
        screen.getByText("Центр локалізації", { selector: "h1" }),
      ).toBeInTheDocument();
      unmount();
    }
    expect(localizationCenterMetadata.status).toBe("draft");
  });

  it("shows the access denied state without any administration content", () => {
    render(<Prototype scenario="access-denied" />);
    expect(screen.getByText("Доступ заборонено")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("shows the blocked non-Ukrainian activation reason", () => {
    render(<Prototype scenario="language-activate-non-uk-blocked" />);
    expect(screen.getByRole("status")).toHaveTextContent("production-шлюз");
  });

  it("rejects an invalid ICU draft and keeps save disabled", () => {
    render(<Prototype scenario="icu-invalid" />);
    expect(screen.getAllByText("Помилка").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeDisabled();
  });

  it("reports a conflict instead of overwriting when the revision moved on", () => {
    render(<Prototype scenario="edit-conflict" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Конфлікт редагування");
    expect(
      screen.getByRole("button", { name: "Перезавантажити версію" }),
    ).toBeInTheDocument();
  });

  it("asks before discarding unsaved changes when another key is chosen", () => {
    render(<Prototype scenario="unsaved-changes" />);
    fireEvent.click(screen.getByRole("button", { name: "nav.news" }));
    expect(screen.getByText("Є незбережені зміни")).toBeInTheDocument();
  });

  it("saves a valid edit locally and bumps the displayed catalog version", () => {
    render(<Prototype scenario="translation-edit" />);
    const textarea = screen.getByLabelText("Редагований переклад");
    fireEvent.change(textarea, { target: { value: "Sign in to continue" } });
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getByText(/Переклад збережено/)).toBeInTheDocument();
    expect(screen.getByText("Версія каталогу 413")).toBeInTheDocument();
  });

  it("filters the translation list by search", () => {
    render(<Prototype scenario="translations-workspace" />);
    fireEvent.change(screen.getByLabelText("Пошук"), {
      target: { value: "nav.news" },
    });
    expect(
      screen.getByRole("button", { name: "nav.news" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "auth.login.submit" }),
    ).toBeNull();
  });

  it("does not put any tab content outside the Command Deck screen", () => {
    render(<Prototype scenario="change-history" />);
    const panel = screen.getByRole("tabpanel");
    expect(
      within(panel).getByText(
        /Значення перекладів видно лише з правом читання історії/,
      ),
    ).toBeInTheDocument();
  });
});
