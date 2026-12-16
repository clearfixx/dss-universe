import type { LocalizationFailure } from "./localization-center-model";

/**
 * Ukrainian messages for typed failures. Each message names only the cause the
 * editor can act on. Nothing here shows a server message, token or payload.
 */
export function failureMessage(failure: LocalizationFailure): string {
  switch (failure.kind) {
    case "unauthenticated":
      return "Сесію завершено. Увійдіть знову, щоб продовжити.";
    case "denied":
      return failure.code === "ADMIN_ELEVATION_REQUIRED"
        ? "Потрібне підтвердження адміністративного доступу. Підтвердіть пароль і спробуйте знову."
        : "Недостатньо прав для цієї дії.";
    case "conflict":
      return conflictMessage(failure.reason);
    case "validation":
      return "Перевірте введені дані. Деякі значення не пройшли перевірку.";
    case "unavailable":
      return "Сервіс локалізації тимчасово недоступний. Спробуйте пізніше.";
  }
}

export function conflictMessage(reason: string): string {
  switch (reason) {
    case "STALE_VERSION":
      return "Запис змінено в іншому місці. Оновіть сторінку, перш ніж зберігати.";
    case "GENERATION_CHANGED":
    case "RECORD_DELETED":
      return "Запис було видалено або створено заново. Оновіть сторінку.";
    case "ALREADY_EXISTS":
      return "Такий запис уже існує.";
    case "KEY_RETIRED":
      return "Ключ архівовано. Переклади для нього більше не зберігаються.";
    case "SOURCE_CHANGED":
      return "Українське джерело змінилося. Перегляньте його перед збереженням.";
    default:
      return "Запис не збережено через конфлікт. Оновіть сторінку.";
  }
}
