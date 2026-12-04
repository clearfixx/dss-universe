"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-author-picker.tsx
 *
 * 🎯 Purpose:
 * Author picker for a News article: a debounced search of members by username
 * or display name, a bounded page of candidates, and keyboard selection. The
 * current author stays visible whatever the results are.
 *
 * ⚠️ Important:
 * Candidates load on demand, so the news list is never blocked by them. A reply
 * to an older request is ignored. The API decides who may search and who may be
 * chosen; a refusal or outage is shown here, not hidden.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { useEffect, useId, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { NewsPagination } from "@/features/news/news-pagination";

import { field } from "./community-hub-admin-kit";
import {
  findNewsAuthors,
  type NewsAuthorChoice,
  type NewsAuthorPage,
} from "./news-author-actions";

type Status = "loading" | "ready" | "error";
const DEBOUNCE_MS = 250;

export function NewsAuthorPicker({
  current,
  onSelect,
  disabled = false,
}: {
  current: Readonly<{ id: string; label: string }>;
  onSelect: (choice: NewsAuthorChoice) => void;
  disabled?: boolean;
}) {
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  // The settled reply carries the key of the request it answers; status is derived from it,
  // so a request in flight is always shown as loading and no state is set inside an effect.
  const [settled, setSettled] = useState<Readonly<{
    key: string;
    result: Awaited<ReturnType<typeof findNewsAuthors>>;
  }> | null>(null);
  const [active, setActive] = useState(-1);
  const inputId = useId();
  const listId = useId();
  const key = query + "|" + page + "|" + attempt;

  // Debounce the term; a new search returns to the first page.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(term.trim());
      setPage(1);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    // A reply to an older request is dropped once a newer request (or unmount) replaces it.
    let current = true;
    const requested = key;
    findNewsAuthors({ term: query, page }).then((result) => {
      if (current) setSettled({ key: requested, result });
    });
    return () => {
      current = false;
    };
    // The key already encodes query, page and attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reply = settled && settled.key === key ? settled.result : null;
  const status: Status = reply === null ? "loading" : reply.ok ? "ready" : "error";
  const error = reply && !reply.ok ? reply.error.message : null;
  const data = reply && reply.ok ? reply.data : null;
  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;

  function changePage(next: number) {
    setPage(next);
    setActive(-1);
  }

  function retry() {
    setActive(-1);
    setAttempt((n) => n + 1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, -1));
    } else if (event.key === "Enter" && active >= 0 && items[active]) {
      event.preventDefault();
      onSelect(items[active]);
    } else if (event.key === "Escape") {
      setTerm("");
      setActive(-1);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        Поточний автор: <strong>{current.label}</strong>
      </p>
      <label htmlFor={inputId} className="block space-y-1 text-sm">
        <span>Пошук автора за логіном або іменем</span>
        <input
          id={inputId}
          className={field}
          type="search"
          value={term}
          disabled={disabled}
          role="combobox"
          aria-expanded={status === "ready" && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(event) => {
            setTerm(event.target.value);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
        />
      </label>

      {status === "loading" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Завантаження кандидатів…
        </p>
      ) : null}

      {status === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <span>{error ?? "Не вдалося завантажити кандидатів."}</span>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Спробувати ще раз
          </Button>
        </div>
      ) : null}

      {status === "ready" && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Нікого не знайдено.</p>
      ) : null}

      {status === "ready" && items.length > 0 ? (
        <ul id={listId} role="listbox" aria-label="Кандидати на автора" className="max-h-60 divide-y divide-border overflow-y-auto rounded-md border border-border">
          {items.map((item, index) => (
            <li
              key={item.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onClick={() => !disabled && onSelect(item)}
              className={`flex cursor-pointer flex-col px-3 py-2 text-sm ${
                index === active ? "bg-secondary" : "hover:bg-secondary"
              }`}
            >
              <span className="font-medium">{item.displayName ?? item.username}</span>
              <span className="text-xs text-muted-foreground">@{item.username}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {data && totalPages > 1 ? (
        <NewsPagination
          mode="PAGES"
          totalPages={totalPages}
          activePages={[page]}
          canLoadMore={false}
          onPageChange={changePage}
          onLoadMore={() => undefined}
          noun="сторінку"
        />
      ) : null}
    </div>
  );
}
