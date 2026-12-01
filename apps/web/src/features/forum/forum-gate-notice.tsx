"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-gate-notice.tsx
 *
 * 🎯 Purpose:
 * What a reader must do to open hidden content. The page loads the policies
 * once and shares them with every locked block and file below it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";

import {
  forumGateConditions,
  type ForumGate,
  type ForumGateCondition,
} from "./forum-gate-model";

type Gates = Readonly<{
  signedIn: boolean;
  byId: Readonly<Record<string, ForumGate>>;
}>;

const GateContext = createContext<Gates | null>(null);

export function ForumGates({
  signedIn,
  byId,
  children,
}: Gates & { children: ReactNode }) {
  return (
    <GateContext.Provider value={{ signedIn, byId }}>
      {children}
    </GateContext.Provider>
  );
}

function Conditions({ items }: { items: readonly ForumGateCondition[] }) {
  return (
    <ul className="mt-1 space-y-1">
      {items.map((item) => (
        <li key={item.text} className="flex items-start gap-2 text-slate-200">
          {item.met ? (
            <Check
              className="mt-0.5 size-4 shrink-0 text-emerald-400"
              aria-label="Виконано"
            />
          ) : (
            <Circle
              className="mt-1 size-3 shrink-0 text-slate-500"
              aria-label={item.met === false ? "Не виконано" : undefined}
              aria-hidden={item.met === null ? true : undefined}
            />
          )}
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Conditions of one locked block or file. */
export function ForumGateNotice({ gateId }: { gateId: string | null }) {
  const gates = useContext(GateContext);
  const gate = gateId ? gates?.byId[gateId] : undefined;
  if (gates && !gates.signedIn) {
    return (
      <p>
        <Link href="/login" className="text-violet-300 hover:underline">
          Увійдіть
        </Link>
        , щоб побачити умови доступу.
      </p>
    );
  }
  if (!gate) return <p>Відкриється, коли виконаєте умови автора.</p>;
  const { heading, groups, numbers, readOnly } = forumGateConditions(gate);
  return (
    <div>
      {groups.length ? (
        <>
          <p>Обов’язкова умова:</p>
          <Conditions items={groups} />
        </>
      ) : null}
      {numbers.length ? (
        <div className={groups.length ? "mt-2" : undefined}>
          <p>{heading}</p>
          <Conditions items={numbers} />
        </div>
      ) : null}
      {readOnly ? (
        <p className="mt-2 text-amber-300">
          У режимі «Лише читання» прихований вміст недоступний.
        </p>
      ) : null}
    </div>
  );
}
