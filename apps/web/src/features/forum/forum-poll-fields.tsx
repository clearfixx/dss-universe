"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-poll-fields.tsx
 *
 * 🎯 Purpose:
 * «Додати опитування»: the switch and poll fields shared by the new topic
 * form and the editing of the first post.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Plus, Trash2 } from "lucide-react";

export type ForumPollDraft = Readonly<{
  on: boolean;
  question: string;
  options: string[];
  anonymous: boolean;
}>;

export const EMPTY_POLL: ForumPollDraft = {
  on: false,
  question: "",
  options: ["", ""],
  anonymous: false,
};

/** Null when the poll is off; `invalid` while it is half filled. */
export function forumPollInput(draft: ForumPollDraft) {
  const options = draft.options.map((o) => o.trim()).filter(Boolean);
  const question = draft.question.trim();
  return {
    invalid: draft.on && (!question || options.length < 2),
    input: draft.on
      ? {
          question,
          options,
          maxChoices: 1,
          visibility: draft.anonymous
            ? ("ANONYMOUS" as const)
            : ("OPEN" as const),
        }
      : null,
  };
}

const field =
  "w-full rounded-md border border-input bg-field px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

export function ForumPollFields({
  value,
  onChange,
}: {
  value: ForumPollDraft;
  onChange: (next: ForumPollDraft) => void;
}) {
  const { on: pollOn, question, options, anonymous } = value;
  const setPollOn = (on: boolean) => onChange({ ...value, on });
  const setQuestion = (next: string) => onChange({ ...value, question: next });
  const setOptions = (next: string[]) => onChange({ ...value, options: next });
  const setAnonymous = (next: boolean) =>
    onChange({ ...value, anonymous: next });

  return (
    <section className="rounded-card border border-border bg-secondary p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={pollOn}
          aria-label="Додати опитування"
          onClick={() => setPollOn(!pollOn)}
          className={`relative h-5 w-9 shrink-0 rounded-full transition ${
            pollOn ? "bg-violet-600" : "bg-secondary"
          }`}
        >
          <span
            className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${
              pollOn ? "left-[1.125rem]" : "left-0.5"
            }`}
          />
        </button>
        <span className="text-sm font-semibold" aria-hidden="true">
          Додати опитування
        </span>
      </div>
      {pollOn ? (
        <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_13rem]">
          <div className="space-y-2">
            <input
              className={field}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Питання опитування"
              aria-label="Питання опитування"
            />
            {options.map((option, index) => (
              <div key={index} className="flex gap-2">
                <input
                  className={field}
                  value={option}
                  onChange={(event) =>
                    setOptions(
                      options.map((o, i) =>
                        i === index ? event.target.value : o,
                      ),
                    )
                  }
                  placeholder={`Варіант ${index + 1}`}
                  aria-label={`Варіант ${index + 1}`}
                />
                {options.length > 2 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions(options.filter((_, i) => i !== index))
                    }
                    aria-label={`Прибрати варіант ${index + 1}`}
                    className="rounded-md px-2 text-muted-foreground hover:bg-secondary hover:text-rose-300"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
            {options.length < 10 ? (
              <button
                type="button"
                onClick={() => setOptions([...options, ""])}
                className="inline-flex items-center gap-1 text-sm text-link hover:text-link"
              >
                <Plus className="size-4" aria-hidden="true" />
                Додати варіант
              </button>
            ) : null}
          </div>
          <fieldset className="space-y-2 text-sm md:border-l md:border-border md:pl-4">
            <legend className="mb-2 font-medium text-foreground">
              Тип опитування
            </legend>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="poll-visibility"
                checked={!anonymous}
                onChange={() => setAnonymous(false)}
                className="mt-1 accent-primary"
              />
              Відкрите (видно, хто голосував)
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="poll-visibility"
                checked={anonymous}
                onChange={() => setAnonymous(true)}
                className="mt-1 accent-primary"
              />
              Анонімне
            </label>
            <p className="pt-1 text-xs text-muted-foreground">
              Без дедлайну; голос не можна змінити.
            </p>
          </fieldset>
        </div>
      ) : null}
    </section>
  );
}
