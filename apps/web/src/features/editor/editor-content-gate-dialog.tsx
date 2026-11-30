/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-content-gate-dialog.tsx
 *
 * 🎯 Purpose:
 * Provides the custom DSS builder for persisted ALL/ANY Content Gate policies.
 *
 * 🧠 Responsibilities:
 * • collects bounded global eligibility requirements;
 * • distinguishes numeric thresholds from group membership;
 * • persists the policy through a token-safe server action;
 * • returns only the immutable gate ID to the editor document.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

"use client";

import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  createEditorContentGate,
  type EditorContentGateInput,
} from "./editor-actions";
import styles from "./editor-content-gate-dialog.module.css";

type Requirement = EditorContentGateInput["requirements"][number];
const KINDS: Array<{ value: Requirement["kind"]; label: string }> = [
  { value: "ACCOUNT_AGE_DAYS", label: "Вік акаунта (днів)" },
  { value: "COMMENTS", label: "Коментарі" },
  { value: "FORUM_POSTS", label: "Теми на форумі" },
  { value: "PUBLICATIONS", label: "Публікації" },
  { value: "REPUTATION", label: "Репутація" },
  { value: "GROUP", label: "Група користувачів" },
];

export function EditorContentGateDialog({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (gateId: string) => void;
}) {
  const [operator, setOperator] = useState<"ALL" | "ANY">("ALL");
  const [requirements, setRequirements] = useState<Requirement[]>([
    { kind: "ACCOUNT_AGE_DAYS", threshold: 30 },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (index: number, next: Requirement): void => {
    setRequirements((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? next : item)),
    );
  };
  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      const gate = await createEditorContentGate({ operator, requirements });
      onSelect(gate.id);
    } catch (reason) {
      // Server messages are English (and masked in production builds).
      setError(
        reason instanceof Error &&
          reason.message.includes("Insufficient permissions")
          ? "У вас немає права створювати приховані блоки."
          : "Не вдалося створити прихований блок. Перевірте умови й спробуйте ще раз.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={onClose}>
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Налаштування прихованого вмісту"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <span>
            <ShieldCheck aria-hidden="true" /> <strong>Прихований вміст</strong>
          </span>
          <button type="button" onClick={onClose} aria-label="Закрити вікно">
            ×
          </button>
        </header>
        <p>
          {operator === "ALL"
            ? "Блок побачить той, хто виконує всі умови."
            : "Блок побачить той, хто виконує хоча б одну умову."}
        </p>
        <div className={styles.operator}>
          {(["ALL", "ANY"] as const).map((value) => (
            <button
              key={value}
              type="button"
              data-active={operator === value}
              onClick={() => setOperator(value)}
            >
              {value === "ALL" ? "Усі умови" : "Будь-яка умова"}
            </button>
          ))}
        </div>
        <div className={styles.requirements}>
          {requirements.map((requirement, index) => (
            <div
              className={styles.requirement}
              key={`${requirement.kind}-${index}`}
            >
              <select
                aria-label={`Умова ${index + 1}`}
                value={requirement.kind}
                onChange={(event) => {
                  const kind = event.target.value as Requirement["kind"];
                  update(
                    index,
                    kind === "GROUP"
                      ? { kind, groupKey: "Premium" }
                      : { kind, threshold: 0 },
                  );
                }}
              >
                {KINDS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {requirement.kind === "GROUP" ? (
                <input
                  aria-label="Потрібна група"
                  value={requirement.groupKey ?? ""}
                  onChange={(event) =>
                    update(index, {
                      kind: "GROUP",
                      groupKey: event.target.value,
                    })
                  }
                />
              ) : (
                <input
                  aria-label="Потрібне значення"
                  type="number"
                  min={0}
                  value={requirement.threshold ?? 0}
                  onChange={(event) =>
                    update(index, {
                      kind: requirement.kind,
                      threshold: Number(event.target.value),
                    })
                  }
                />
              )}
              <button
                type="button"
                aria-label="Прибрати умову"
                disabled={requirements.length === 1}
                onClick={() =>
                  setRequirements((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
              >
                <Trash2 aria-hidden="true" size={16} />
              </button>
            </div>
          ))}
        </div>
        <button
          className={styles.add}
          type="button"
          disabled={requirements.length >= 6}
          onClick={() =>
            setRequirements((current) => [
              ...current,
              { kind: "COMMENTS", threshold: 1 },
            ])
          }
        >
          <Plus aria-hidden="true" size={16} /> Додати умову
        </button>
        <aside>
          Premium відкриває такі блоки без виконання числових умов і бачить про
          це позначку. Обмеження модерації мають пріоритет.
        </aside>
        {error ? <p className={styles.error}>{error}</p> : null}
        <footer>
          <button type="button" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" disabled={saving} onClick={() => void save()}>
            {saving ? "Створення…" : "Приховати"}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** Hidden content needs real rules, not a CSS invisibility cloak. */
