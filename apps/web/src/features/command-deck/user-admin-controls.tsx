"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-admin-controls.tsx
 *
 * 🎯 Purpose:
 * Shared controls of the Command Deck users pages: icon-only actions with
 * tooltips, the online dot, and the ban / read-only / lift-ban dialogs.
 *
 * ⚠️ Important:
 * Each sanction goes through its own server action; the API checks the
 * permission of every sanction.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Ban, PenOff, Unlock } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ForumActionDialog } from "@/features/forum/forum-action-dialog";

import { liftBan } from "./ban-admin-actions";
import {
  banUserAccount,
  setUserReadOnly,
} from "./user-admin-actions";

export type AccountBanRuleView = Readonly<{
  id: string;
  code: string;
  text: string;
}>;

export function IconAction({
  label,
  children,
  onClick,
  href,
}: {
  label: string;
  children: ReactNode;
  onClick?: () => void;
  href?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? (
          <Button variant="ghost" size="icon" aria-label={label} asChild>
            <Link href={href}>{children}</Link>
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            onClick={onClick}
          >
            {children}
          </Button>
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function OnlineDot({ online }: { online: boolean }) {
  const label = online ? "Онлайн" : "Офлайн";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={label}
          className={
            "inline-block size-2.5 rounded-full " +
            (online ? "bg-emerald-500" : "bg-rose-500")
          }
        />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Ban and read-only buttons with their dialogs. */
export function UserSanctionActions({
  userId,
  username,
  rules,
}: {
  userId: string;
  username: string;
  rules: readonly AccountBanRuleView[];
}) {
  return (
    <>
      <ForumActionDialog
        title="Заблокувати користувача"
        description={`Постійний бан для @${username}. Вкажіть порушене правило та пояснення.`}
        confirmLabel="Заблокувати"
        destructive
        fields={[
          {
            name: "ruleId",
            label: "Порушене правило",
            kind: "select",
            required: true,
            options: rules.map((rule) => ({
              value: rule.id,
              label: `${rule.code}: ${rule.text}`,
            })),
          },
          {
            name: "comment",
            label: "Пояснення",
            kind: "textarea",
            required: true,
            placeholder: "Що саме сталося",
          },
        ]}
        run={(values) =>
          banUserAccount({
            subjectId: userId,
            ruleId: values.ruleId ?? "",
            comment: (values.comment ?? "").trim(),
          })
        }
        trigger={(open) => (
          <IconAction label="Заблокувати" onClick={open}>
            <Ban className="size-4" aria-hidden />
          </IconAction>
        )}
      />
      <ForumActionDialog
        title="Режим тільки читання"
        description={`@${username} зможе читати, але не публікувати до вказаної дати.`}
        confirmLabel="Увімкнути"
        fields={[
          {
            name: "reason",
            label: "Причина",
            kind: "textarea",
            required: true,
            placeholder: "Причина обмеження",
          },
          {
            name: "expiresAt",
            label: "Діє до",
            kind: "date",
            required: true,
          },
        ]}
        run={(values) =>
          setUserReadOnly({
            subjectId: userId,
            reason: (values.reason ?? "").trim(),
            // End of the chosen day in the admin's local time.
            expiresAt: new Date(`${values.expiresAt}T23:59:59`).toISOString(),
          })
        }
        trigger={(open) => (
          <IconAction label="Режим тільки читання" onClick={open}>
            <PenOff className="size-4" aria-hidden />
          </IconAction>
        )}
      />
    </>
  );
}

/** Lifts the active ban of a banned account; the reason is recorded. */
export function LiftBanAction({ banId }: { banId: string }) {
  return (
    <ForumActionDialog
      title="Зняти бан"
      description="Обліковий запис знову стане активним. Вкажіть причину зняття."
      confirmLabel="Зняти бан"
      fields={[
        {
          name: "reason",
          label: "Причина зняття",
          kind: "textarea",
          required: true,
        },
      ]}
      run={(values) => liftBan(banId, (values.reason ?? "").trim())}
      trigger={(open) => (
        <Button type="button" variant="outline" onClick={open}>
          <Unlock className="size-4" aria-hidden />
          Зняти бан
        </Button>
      )}
    />
  );
}
