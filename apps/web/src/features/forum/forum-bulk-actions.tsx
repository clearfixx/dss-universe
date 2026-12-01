/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bulk-actions.tsx
 *
 * 🎯 Purpose:
 * Bulk moderation in a section (owner 2026-11-30): a button turns on topic
 * selection, a bar offers the actions, and each is confirmed once.
 *
 * 🧠 Responsibilities:
 * • keeps the selection shared by the pinned block and the topic table;
 * • swaps each row's menu for a checkbox while selecting;
 * • keeps only the failed topics selected after a partial failure.
 *
 * ⚠️ Important:
 * Only topics on the current page can be selected.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import {
  Archive,
  ArchiveRestore,
  ListChecks,
  Lock,
  LockOpen,
  MoveRight,
  Pin,
  PinOff,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

import {
  ForumActionDialog,
  type ForumDialogValues,
} from "./forum-action-dialog";
import {
  closeForumTopic,
  moveForumTopic,
  reopenForumTopic,
  setForumTopicArchived,
  setForumTopicPinned,
  setForumTopicTrashed,
} from "./forum-actions";
import { REMOVAL_FIELDS, removalFrom, removalProblem } from "./forum-removal";
import {
  bulkFailureText,
  bulkTargets,
  runBulk,
  type ForumBulkAction,
  type ForumBulkTopic,
} from "./forum-bulk-model";
import { forumError, type ForumResult } from "./forum-errors";
import type { ForumMoveTarget } from "./forum-topic-row-menu";

type Bulk = Readonly<{
  topics: readonly ForumBulkTopic[];
  selecting: boolean;
  selected: ReadonlySet<string>;
  toggle: (id: string) => void;
  select: (ids: readonly string[]) => void;
  setSelecting: (on: boolean) => void;
}>;

const BulkContext = createContext<Bulk | null>(null);

export function ForumBulkProvider({
  topics,
  children,
}: {
  /** Topics on this page that the viewer may moderate. */
  topics: readonly ForumBulkTopic[];
  children: ReactNode;
}) {
  const [selecting, setSelectingState] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  // Topics that left the page drop out of the selection with them.
  const selected = new Set(
    topics.filter(({ id }) => chosen.has(id)).map(({ id }) => id),
  );
  const value: Bulk = {
    topics,
    selecting,
    selected,
    toggle: (id) => {
      const next = new Set(selected);
      if (!next.delete(id)) next.add(id);
      setChosen(next);
    },
    select: (ids) => setChosen(new Set(ids)),
    setSelecting: (on) => {
      setSelectingState(on);
      if (!on) setChosen(new Set());
    },
  };
  return <BulkContext.Provider value={value}>{children}</BulkContext.Provider>;
}

/** The right edge of a topic row: its menu, or a checkbox while selecting. */
export function ForumTopicSlot({
  topicId,
  title,
  children,
}: {
  topicId: string;
  title: string;
  children: ReactNode;
}) {
  const bulk = useContext(BulkContext);
  if (!bulk?.selecting) return <>{children}</>;
  return (
    <label className="flex size-8 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        className="size-4 accent-violet-500"
        aria-label={`Вибрати тему «${title}»`}
        checked={bulk.selected.has(topicId)}
        onChange={() => bulk.toggle(topicId)}
      />
    </label>
  );
}

type ActionView = Readonly<{
  label: string;
  icon: LucideIcon;
  question: string;
  description: string;
  danger?: boolean;
}>;

const VIEWS: Record<ForumBulkAction, ActionView> = {
  close: {
    label: "Закрити",
    icon: Lock,
    question: "Закрити теми?",
    description: "Нові відповіді стануть недоступні; теми лишаться видимими.",
  },
  reopen: {
    label: "Відкрити",
    icon: LockOpen,
    question: "Відкрити теми знову?",
    description: "У темах знову можна буде відповідати.",
  },
  pin: {
    label: "Закріпити",
    icon: Pin,
    question: "Закріпити теми?",
    description: "Ліміт закріплених тем розділу враховується.",
  },
  unpin: {
    label: "Відкріпити",
    icon: PinOff,
    question: "Відкріпити теми?",
    description: "Теми повернуться до загального списку.",
  },
  move: {
    label: "Перемістити",
    icon: MoveRight,
    question: "Перемістити теми",
    description: "Куратори переходять разом із темами.",
  },
  archive: {
    label: "В архів",
    icon: Archive,
    question: "Перенести теми в архів?",
    description: "Архівні теми закриті для відповідей, але лишаються видимими.",
  },
  unarchive: {
    label: "З архіву",
    icon: ArchiveRestore,
    question: "Повернути теми з архіву?",
    description: "Теми знову з’являться серед активних.",
  },
  trash: {
    label: "У кошик",
    icon: Trash2,
    question: "Перемістити теми в кошик?",
    description:
      "Учасники їх не бачитимуть; модератори можуть відновити будь-коли.",
    danger: true,
  },
};

function command(
  action: ForumBulkAction,
  topic: ForumBulkTopic,
  values: ForumDialogValues,
): Promise<ForumResult<unknown>> {
  switch (action) {
    case "close":
      return closeForumTopic(topic.id);
    case "reopen":
      return reopenForumTopic(topic.id);
    case "pin":
      return setForumTopicPinned(topic.id, true);
    case "unpin":
      return setForumTopicPinned(topic.id, false);
    case "move":
      return moveForumTopic(topic.id, values.forumId);
    case "archive":
      return setForumTopicArchived(topic.id, true);
    case "unarchive":
      return setForumTopicArchived(topic.id, false);
    case "trash":
      return setForumTopicTrashed(topic.id, removalFrom(values));
  }
}

export function ForumBulkToolbar({
  forums,
  forumId,
}: {
  forums: readonly ForumMoveTarget[];
  forumId: string;
}) {
  const bulk = useContext(BulkContext);
  const router = useRouter();
  const [active, setActive] = useState<ForumBulkAction | null>(null);
  if (!bulk || !bulk.topics.length) return null;
  if (!bulk.selecting) {
    return (
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => bulk.setSelecting(true)}
        >
          <ListChecks className="size-4" aria-hidden="true" />
          Масові дії
        </Button>
      </div>
    );
  }

  const chosen = bulk.topics.filter(({ id }) => bulk.selected.has(id));
  const all = chosen.length === bulk.topics.length;
  const targets = active ? bulkTargets(active, chosen) : [];
  const skipped = chosen.length - targets.length;

  const run = async (
    action: ForumBulkAction,
    values: ForumDialogValues,
  ): Promise<ForumResult<unknown>> => {
    if (action === "trash") {
      const problem = removalProblem(values);
      if (problem) return problem;
    }
    const failures = await runBulk(targets, (topic) =>
      command(action, topic, values),
    );
    // What failed stays selected, ready for another try.
    bulk.select(failures.map(({ topic }) => topic.id));
    if (!failures.length) return { ok: true, data: null };
    router.refresh();
    return {
      ok: false,
      error: forumError("CONFLICT", bulkFailureText(failures, targets.length)),
    };
  };

  return (
    <div
      role="toolbar"
      aria-label="Масові дії з темами"
      className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/40 bg-slate-950/95 px-3 py-2 backdrop-blur"
    >
      <label className="flex cursor-pointer items-center gap-2 pr-1 text-sm text-slate-200">
        <input
          type="checkbox"
          className="size-4 accent-violet-500"
          checked={all}
          onChange={() =>
            bulk.select(all ? [] : bulk.topics.map(({ id }) => id))
          }
        />
        Вибрати всі на сторінці
      </label>
      <span role="status" className="text-sm text-slate-400">
        Вибрано: {chosen.length}
      </span>
      <span className="flex flex-wrap gap-1.5">
        {(Object.keys(VIEWS) as ForumBulkAction[]).map((action) => {
          const view = VIEWS[action];
          if (!bulkTargets(action, chosen).length) return null;
          return (
            <Button
              key={action}
              type="button"
              variant={view.danger ? "destructive" : "outline"}
              size="sm"
              onClick={() => setActive(action)}
            >
              <view.icon className="size-4" aria-hidden="true" />
              {view.label}
            </Button>
          );
        })}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="ml-auto"
        onClick={() => bulk.setSelecting(false)}
      >
        <X className="size-4" aria-hidden="true" />
        Завершити
      </Button>
      {active ? (
        <ForumActionDialog
          key={active}
          open
          onOpenChange={(open) => {
            if (!open) setActive(null);
          }}
          title={VIEWS[active].question}
          description={`Тем: ${targets.length}.${
            skipped ? ` Пропущено, бо дія їх не стосується: ${skipped}.` : ""
          } ${VIEWS[active].description}`}
          confirmLabel={VIEWS[active].label}
          destructive={VIEWS[active].danger}
          fields={
            active === "trash"
              ? REMOVAL_FIELDS
              : active === "move"
                ? [
                    {
                      name: "forumId",
                      label: "Новий розділ",
                      kind: "select",
                      required: true,
                      options: forums
                        .filter((forum) => forum.id !== forumId)
                        .map((forum) => ({
                          value: forum.id,
                          label: `${forum.category} › ${forum.title}`,
                        })),
                    },
                  ]
                : []
          }
          run={(values) => run(active, values)}
        />
      ) : null}
    </div>
  );
}
