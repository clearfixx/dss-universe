"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-purge-dialog.tsx
 *
 * 🎯 Purpose:
 * Confirms permanent deletion (owner mockup «Потік остаточного видалення»):
 * the warning and a required comment that goes to the log.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ForumActionDialog } from "./forum-action-dialog";
import type { ForumResult } from "./forum-errors";

export function ForumPurgeDialog({
  title,
  description,
  run,
  onClose,
}: {
  title: string;
  description: string;
  run: (reason: string) => Promise<ForumResult<unknown>>;
  onClose: () => void;
}) {
  return (
    <ForumActionDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={description}
      confirmLabel="Видалити остаточно"
      destructive
      fields={[
        {
          name: "reason",
          label: "Причина та коментар",
          kind: "textarea",
          required: true,
          hint: "Запишеться в журнал. Не повторюйте тут те, що видаляєте.",
        },
      ]}
      run={(values) => run(values.reason.trim())}
    />
  );
}
