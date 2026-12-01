/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-removal.ts
 *
 * 🎯 Purpose:
 * Why a topic goes to the trash: the owner's list of reasons and the dialog
 * fields shared by every "to trash" button.
 *
 * ⚠️ Important:
 * The API enforces the same rules; «Інше» always needs a comment.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumRemovalReason } from "@/gql/graphql";

import type {
  ForumDialogField,
  ForumDialogValues,
} from "./forum-action-dialog";
import { forumError, type ForumResult } from "./forum-errors";

export type ForumRemoval = Readonly<{
  reason: ForumRemovalReason;
  comment: string | null;
}>;

export const REMOVAL_LABELS: Readonly<Record<ForumRemovalReason, string>> = {
  RULES: "Порушення правил спільноти",
  SPAM: "Спам / флуд",
  FORBIDDEN: "Заборонений контент",
  ADVERTISING: "Реклама без дозволу",
  PERSONAL_DATA: "Особисті дані",
  OTHER: "Інше (вказати в коментарі)",
};

export const REMOVAL_FIELDS: readonly ForumDialogField[] = [
  {
    name: "reason",
    label: "Причина видалення",
    kind: "select",
    required: true,
    options: Object.entries(REMOVAL_LABELS).map(([value, label]) => ({
      value,
      label,
    })),
  },
  {
    name: "comment",
    label: "Коментар",
    kind: "textarea",
    hint: "До 500 символів. Обов’язковий для причини «Інше».",
  },
];

export function removalFrom(values: ForumDialogValues): ForumRemoval {
  return {
    reason: values.reason as ForumRemovalReason,
    comment: values.comment?.trim() || null,
  };
}

/** What the dialog can explain before asking the API; null when fine. */
export function removalProblem(
  values: ForumDialogValues,
): ForumResult<never> | null {
  const { reason, comment } = removalFrom(values);
  const message =
    reason === "OTHER" && !comment
      ? "Для причини «Інше» напишіть коментар."
      : comment && comment.length > 500
        ? "Коментар довший за 500 символів."
        : null;
  return message
    ? { ok: false, error: forumError("INVALID_INPUT", message) }
    : null;
}
