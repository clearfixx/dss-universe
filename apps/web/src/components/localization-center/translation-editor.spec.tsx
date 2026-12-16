import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/localization-center/localization-center-actions", () => ({
  saveLocalizationTranslationAction: (...args: unknown[]) => save(...args),
}));

import { TranslationEditor } from "./translation-editor";
import type { KeyView } from "@/features/localization-center/localization-center-model";

const KEY: KeyView = {
  id: "key-row",
  generationId: "key-gen",
  key: "app.title",
  namespace: "app",
  origin: "CUSTOM",
  sourceUk: "Заголовок",
  sourceVersion: 2,
  context: null,
  version: 1,
  updatedAt: "2026-12-16T00:00:00.000Z",
  retiredAt: null,
  selectedStatus: "STALE",
  translations: [
    {
      generationId: "tr-gen",
      version: 4,
      locale: "de",
      value: "Titel alt",
      status: "STALE",
      invalid: false,
      sourceVersion: 1,
      updatedAt: "2026-12-16T00:00:00.000Z",
      updatedById: null,
    },
  ],
};

function typeDraft(text: string) {
  fireEvent.change(screen.getByLabelText(/Переклад \(de\)/), { target: { value: text } });
}

describe("TranslationEditor conflict handling", () => {
  beforeEach(() => {
    save.mockReset();
    refresh.mockReset();
  });

  it("keeps the unsaved draft and shows the server value on a stale version", async () => {
    save.mockResolvedValueOnce({
      ok: false,
      failure: { kind: "conflict", reason: "STALE_VERSION", currentVersion: 5 },
    });
    render(<TranslationEditor locale="de" keyRecord={KEY} />);
    typeDraft("Mein Titel");
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Запис змінено/));
    // The draft appears in the conflict panel and in the preview; both must keep it.
    expect(screen.getAllByText("Mein Titel").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Titel alt")).toBeInTheDocument();
  });

  it("requires a confirmed source review before adopting the server state after SOURCE_CHANGED", async () => {
    save.mockResolvedValueOnce({
      ok: false,
      failure: { kind: "conflict", reason: "SOURCE_CHANGED", currentSourceVersion: 3 },
    });
    render(<TranslationEditor locale="de" keyRecord={KEY} />);
    typeDraft("Neuer Titel");
    fireEvent.click(screen.getByRole("button", { name: "Зберегти" }));

    const adopt = await screen.findByRole("button", { name: "Використати актуальну як основу" });
    expect(adopt).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /переглянув/ }));
    expect(adopt).toBeEnabled();
  });

  it("does not save a retired key", () => {
    render(<TranslationEditor locale="de" keyRecord={{ ...KEY, retiredAt: "2026-12-01T00:00:00.000Z" }} />);
    typeDraft("Anderer");
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeDisabled();
  });

  it("shows the ICU preview in the locale of the translation", () => {
    render(<TranslationEditor locale="de" keyRecord={KEY} />);
    typeDraft("Titel");
    expect(screen.getByTestId("icu-preview")).toHaveTextContent("Titel");
  });
});
