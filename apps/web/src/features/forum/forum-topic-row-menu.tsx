/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-topic-row-menu.tsx
 *
 * 🎯 Purpose:
 * The moderator's "⋯" menu on a topic in a section list (owner
 * 2026-11-30): pin, close or reopen, move, merge, archive and trash without
 * opening the topic.
 *
 * ⚠️ Important:
 * Rendered for moderators only, from `viewerAbilities`; the API re-checks
 * every command. Splitting needs post numbers and stays on the topic page.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import {
  Archive,
  ArchiveRestore,
  GitMerge,
  Lock,
  LockOpen,
  MoreHorizontal,
  MoveRight,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  ForumActionDialog,
  topicIdFrom,
  type ForumDialogField,
  type ForumDialogValues,
} from "./forum-action-dialog";
import {
  closeForumTopic,
  mergeForumTopics,
  moveForumTopic,
  reopenForumTopic,
  setForumTopicArchived,
  setForumTopicPinned,
  setForumTopicTrashed,
} from "./forum-actions";
import { REMOVAL_FIELDS, removalFrom, removalProblem } from "./forum-removal";
import type { ForumResult } from "./forum-errors";

export type ForumMoveTarget = Readonly<{
  id: string;
  title: string;
  category: string;
}>;

type Command = Readonly<{
  key: string;
  icon: ReactNode;
  label: string;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  fields?: readonly ForumDialogField[];
  run: (values: ForumDialogValues) => Promise<ForumResult<unknown>>;
  redirectTo?: (values: ForumDialogValues) => string;
}>;

export function ForumTopicRowMenu({
  topic,
  abilities,
  forums,
  path,
}: {
  topic: Readonly<{
    id: string;
    title: string;
    state: string;
    pinned: boolean;
    forumId: string;
  }>;
  abilities: Readonly<{ close: boolean; reopen: boolean }>;
  /** Sections a topic can be moved to. */
  forums: readonly ForumMoveTarget[];
  path: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const archived = topic.state === "ARCHIVED";
  const named = `«${topic.title}»`;

  const commands: Command[] = [
    {
      key: "pin",
      icon: topic.pinned ? (
        <PinOff aria-hidden="true" />
      ) : (
        <Pin aria-hidden="true" />
      ),
      label: topic.pinned ? "Відкріпити" : "Закріпити",
      title: topic.pinned ? "Відкріпити тему?" : "Закріпити тему?",
      description: `${named}. Закріплені теми показуються першими в розділі.`,
      confirmLabel: topic.pinned ? "Відкріпити" : "Закріпити",
      run: () => setForumTopicPinned(topic.id, !topic.pinned, path),
    },
    ...(abilities.close
      ? [
          {
            key: "close",
            icon: <Lock aria-hidden="true" />,
            label: "Закрити тему",
            title: "Закрити тему?",
            description: `${named}. Нові відповіді стануть недоступні; тема лишиться видимою.`,
            confirmLabel: "Закрити",
            run: () => closeForumTopic(topic.id, path),
          },
        ]
      : []),
    ...(abilities.reopen
      ? [
          {
            key: "reopen",
            icon: <LockOpen aria-hidden="true" />,
            label: "Відкрити тему",
            title: "Відкрити тему знову?",
            description: named,
            confirmLabel: "Відкрити",
            run: () => reopenForumTopic(topic.id, path),
          },
        ]
      : []),
    {
      key: "move",
      icon: <MoveRight aria-hidden="true" />,
      label: "Перемістити",
      title: "Перемістити тему",
      description: `${named}. Куратор переходить разом із темою.`,
      confirmLabel: "Перемістити",
      fields: [
        {
          name: "forumId",
          label: "Новий розділ",
          kind: "select",
          required: true,
          options: forums
            .filter((forum) => forum.id !== topic.forumId)
            .map((forum) => ({
              value: forum.id,
              label: `${forum.category} › ${forum.title}`,
            })),
        },
      ],
      run: (values) => moveForumTopic(topic.id, values.forumId, path),
    },
    {
      key: "merge",
      icon: <GitMerge aria-hidden="true" />,
      label: "Об’єднати з темою",
      title: "Об’єднати з іншою темою",
      description: `Усі дописи з ${named} перейдуть у цільову тему; ця тема стане переадресацією.`,
      confirmLabel: "Об’єднати",
      fields: [
        {
          name: "target",
          label: "Цільова тема",
          required: true,
          placeholder: "Посилання на тему або її ID",
        },
      ],
      run: (values) =>
        mergeForumTopics(topic.id, topicIdFrom(values.target), path),
      redirectTo: (values) =>
        `/community/forum/topics/${topicIdFrom(values.target)}`,
    },
    {
      key: "archive",
      icon: archived ? (
        <ArchiveRestore aria-hidden="true" />
      ) : (
        <Archive aria-hidden="true" />
      ),
      label: archived ? "Повернути з архіву" : "В архів",
      title: archived ? "Повернути з архіву?" : "Перенести в архів?",
      description: `${named}. Архівна тема закрита для відповідей, але лишається видимою.`,
      confirmLabel: archived ? "Повернути" : "В архів",
      run: () => setForumTopicArchived(topic.id, !archived, path),
    },
    {
      key: "trash",
      icon: <Trash2 aria-hidden="true" />,
      label: "У кошик",
      title: "Перемістити тему в кошик?",
      description: `${named}. Учасники її не бачитимуть; модератори можуть відновити будь-коли.`,
      confirmLabel: "У кошик",
      danger: true,
      fields: REMOVAL_FIELDS,
      run: async (values) =>
        removalProblem(values) ??
        setForumTopicTrashed(topic.id, removalFrom(values), path),
    },
  ];

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Модерування теми ${named}`}
            className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {commands.map((command) => (
            <div key={command.key}>
              {command.danger ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                onSelect={() => setActive(command.key)}
                className={
                  command.danger
                    ? "text-rose-300 focus:text-rose-200"
                    : undefined
                }
              >
                {command.icon}
                {command.label}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Only the chosen dialog exists, so each starts with empty fields. */}
      {commands
        .filter((command) => command.key === active)
        .map((command) => (
          <ForumActionDialog
            key={command.key}
            open
            onOpenChange={(open) => setActive(open ? command.key : null)}
            title={command.title}
            description={command.description}
            confirmLabel={command.confirmLabel}
            destructive={command.danger}
            fields={command.fields}
            run={command.run}
            redirectTo={command.redirectTo}
          />
        ))}
    </>
  );
}
