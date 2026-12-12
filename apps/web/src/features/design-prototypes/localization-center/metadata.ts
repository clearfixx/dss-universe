import type { PrototypeMetadata } from "../types";

export const localizationCenterMetadata: PrototypeMetadata = {
  id: "localization-center",
  title: "Центр локалізації",
  description:
    "Адміністративний прототип керування мовами інтерфейсу, перекладами, реєстром ключів і історією змін. Усі дії є симуляціями на локальних фікстурах: жодних мутацій і звернень до API.",
  module: "command-deck",
  version: "0.1.0",
  status: "draft",
  specPath: "docs/design/prototypes/LOCALIZATION_CENTER.md",
  scenarios: [
    { id: "overview", label: "Огляд" },
    { id: "languages", label: "Список мов" },
    { id: "language-create-inactive", label: "Створення неактивної мови" },
    { id: "language-rename", label: "Редагування назви мови" },
    {
      id: "language-deactivate-uk-blocked",
      label: "Спроба вимкнути українську",
    },
    { id: "language-dependencies", label: "Залежності мови" },
    {
      id: "language-activate-non-uk-blocked",
      label: "Активація неукраїнської мови заблокована",
    },
    { id: "translations-workspace", label: "Робочий простір перекладів" },
    { id: "translations-search-filter", label: "Пошук і фільтрація" },
    { id: "translation-edit", label: "Редагування перекладу" },
    { id: "icu-plural-edit", label: "ICU plural" },
    { id: "icu-invalid", label: "Невалідний ICU" },
    { id: "translation-missing", label: "Відсутній переклад" },
    { id: "translation-stale", label: "Застарілий переклад" },
    { id: "edit-conflict", label: "Конфлікт конкурентного редагування" },
    { id: "custom-key-create", label: "Створення кастомного ключа" },
    { id: "retired-system-key", label: "Retired системний ключ" },
    { id: "change-history", label: "Історія змін" },
    { id: "unsaved-changes", label: "Незбережені зміни" },
    { id: "loading", label: "Завантаження" },
    { id: "empty", label: "Порожній стан" },
    { id: "error", label: "Помилка" },
    { id: "access-denied", label: "Доступ заборонено" },
  ],
  viewports: ["mobile", "tablet", "laptop", "desktop", "full"],
};
