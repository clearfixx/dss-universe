/**
 * Human-readable Ukrainian messages for administrative elevation states.
 * Pure module: shared by server rendering and the client gate.
 */

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  EMPTY: "Введіть пароль.",
  INVALID_PASSWORD: "Пароль невірний.",
  RATE_LIMITED: "Забагато невдалих спроб. Спробуйте пізніше.",
  UNAUTHENTICATED: "Основну сесію завершено. Увійдіть знову.",
  FORBIDDEN: "Адміністрування для цього облікового запису недоступне.",
  ADMIN_ELEVATION_REQUIRED: "Підтвердіть пароль, щоб продовжити.",
  SERVICE_UNAVAILABLE: "Адміністративний доступ тимчасово недоступний.",
};

const LOCK_REASON_MESSAGES: Readonly<Record<string, string>> = {
  MANUAL: "Адміністративний доступ заблоковано. Підтвердіть пароль, щоб продовжити.",
  IDLE: "Сесію адміністрування завершено через бездіяльність. Підтвердіть пароль.",
  ABSOLUTE: "Строк адміністративної сесії вичерпано. Підтвердіть пароль.",
  SESSION_REVOKED: "Основну сесію завершено. Увійдіть знову.",
  AUTHORITY_CHANGED: "Права змінено. Підтвердіть пароль знову.",
};

export function elevationErrorMessage(code: string | null): string {
  return (code && ERROR_MESSAGES[code]) || ERROR_MESSAGES.SERVICE_UNAVAILABLE!;
}

export function lockReasonMessage(reason: string | null): string | null {
  return reason ? (LOCK_REASON_MESSAGES[reason] ?? null) : null;
}
