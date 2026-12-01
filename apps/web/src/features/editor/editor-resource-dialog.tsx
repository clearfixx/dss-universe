/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-resource-dialog.tsx
 *
 * 🎯 Purpose:
 * Provides DSS-owned Media Library and member suggestion dialogs for editor
 * insertions without coupling Tiptap extensions to GraphQL.
 *
 * 🧠 Responsibilities:
 * • loads only the current actor's READY media through a server action;
 * • searches active, visible members for structured mention insertion;
 * • returns typed media or member selections to the editor surface;
 * • keeps loading, empty, error, and dismissal states accessible.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

"use client";

import {
  FileText,
  ImageIcon,
  RefreshCw,
  Search,
  Upload,
  UserRound,
  Video,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { MediaKind } from "@/gql/graphql";

import styles from "./editor-resource-dialog.module.css";
import { searchEditorMedia, searchMentionMembers } from "./editor-actions";
import { uploadAccept } from "./editor-upload-model";

export type EditorMediaSelection = {
  id: string;
  kind: MediaKind;
  label: string;
};

export type EditorMentionSelection = {
  id: string;
  username: string;
  displayName: string | null;
};

type MediaItem = {
  id: string;
  kind: MediaKind;
  originalFilename: string;
  mimeType: string;
};

type MemberExtras = { avatarUrl?: string | null; isOnline: boolean };

type SearchResult<T> =
  | { ok: true; items: T[] }
  | { ok: false; error: "SIGNED_OUT" | "UNAVAILABLE" };

/** Runs a search server action; only the newest answer is shown. */
function useServerSearch<T>(unavailable: string) {
  const latest = useRef(0);
  const [state, setState] = useState<{
    items?: T[];
    loading: boolean;
    error?: string;
  }>({ loading: false });
  const run = useCallback(
    (request: () => Promise<SearchResult<T>>): void => {
      const ticket = ++latest.current;
      setState((current) => ({ items: current.items, loading: true }));
      const settle = (result: SearchResult<T>): void => {
        if (ticket !== latest.current) return;
        setState(
          result.ok
            ? { items: result.items, loading: false }
            : {
                loading: false,
                error:
                  result.error === "SIGNED_OUT"
                    ? "Сесія закінчилась. Увійдіть знову."
                    : unavailable,
              },
        );
      };
      request().then(settle, () => settle({ ok: false, error: "UNAVAILABLE" }));
    },
    [unavailable],
  );
  return { ...state, run };
}

type MediaDialogProps = {
  mode: "image" | "video" | "attachment";
  onClose: () => void;
  onSelect: (selection: EditorMediaSelection) => void;
  /** New files go to the editor's upload queue; the dialog only picks them. */
  onFiles: (files: File[]) => void;
};

const DIALOG_TITLES = {
  attachment: "Вкладення",
  image: "Зображення",
  video: "Відео",
} as const;

export function EditorMediaDialog({
  mode,
  onClose,
  onSelect,
  onFiles,
}: MediaDialogProps) {
  const [tab, setTab] = useState<"upload" | "library">(
    mode === "video" ? "library" : "upload",
  );
  const [search, setSearch] = useState("");
  const { items, loading, error, run } = useServerSearch<MediaItem>(
    "Не вдалося завантажити список файлів.",
  );
  const kind =
    mode === "image" ? "IMAGE" : mode === "video" ? "VIDEO" : undefined;

  const load = useCallback((): void => {
    run(() =>
      searchEditorMedia({
        first: 24,
        ...(kind ? { kind } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    );
  }, [kind, run, search]);

  useEffect(() => {
    if (tab !== "library") return;
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search, tab]);

  return (
    <DialogShell title={DIALOG_TITLES[mode]} onClose={onClose}>
      {mode !== "video" ? (
        <div role="tablist" aria-label="Джерело файлу" className={styles.tabs}>
          {(
            [
              ["upload", "Завантажити"],
              ["library", "Мої файли"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.hint}>Завантаження відео поки не підтримується.</p>
      )}
      {tab === "upload" && mode !== "video" ? (
        <div role="tabpanel" className={styles.dropzone}>
          <Upload aria-hidden="true" size={26} />
          <p>Перетягніть файли сюди або вставте їх із буфера (Ctrl+V)</p>
          <label className={styles.upload}>
            <span>Вибрати файли</span>
            <input
              type="file"
              multiple
              accept={uploadAccept(mode)}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length) onFiles(files);
              }}
            />
          </label>
          <small>
            {mode === "image"
              ? "JPG, PNG або WebP, до 5 МБ."
              : "JPG, PNG, WebP, PDF, ZIP, TXT або MD, до 25 МБ."}
          </small>
        </div>
      ) : (
        <div role="tabpanel">
          <SearchField
            value={search}
            onChange={setSearch}
            label="Пошук файлу"
          />
          <div className={styles.actions}>
            <button type="button" className={styles.refresh} onClick={load}>
              <RefreshCw aria-hidden="true" size={15} /> Оновити
            </button>
          </div>
          <ResourceState loading={loading} error={error} />
          {!loading && !error && items?.length === 0 ? (
            <p className={styles.empty}>
              {search.trim()
                ? "Нічого не знайдено."
                : "Тут з'являться файли, які ви вже завантажували."}
            </p>
          ) : null}
          <div className={styles.grid}>
            {items?.map((item) => {
              const Icon =
                item.kind === "IMAGE"
                  ? ImageIcon
                  : item.kind === "VIDEO"
                    ? Video
                    : FileText;
              return (
                <button
                  type="button"
                  className={styles.resource}
                  key={item.id}
                  onClick={() =>
                    onSelect({
                      id: item.id,
                      kind: item.kind,
                      label: item.originalFilename,
                    })
                  }
                >
                  <Icon aria-hidden="true" size={20} />
                  <span>{item.originalFilename}</span>
                  <small>{item.mimeType}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </DialogShell>
  );
}

export function EditorMentionDialog({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (selection: EditorMentionSelection) => void;
}) {
  const [search, setSearch] = useState("");
  const {
    items: found,
    loading,
    error,
    run,
  } = useServerSearch<EditorMentionSelection & MemberExtras>(
    "Пошук учасників тимчасово недоступний.",
  );

  useEffect(() => {
    const query = search.trim();
    if (query.length < 2) return;
    const timer = window.setTimeout(
      () => run(() => searchMentionMembers(query)),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [run, search]);

  const items = search.trim().length >= 2 ? found : undefined;
  return (
    <DialogShell title="Mention a member" onClose={onClose}>
      <SearchField
        value={search}
        onChange={setSearch}
        label="Search by username or display name"
        autoFocus
      />
      {search.trim().length < 2 ? (
        <p className={styles.empty}>Enter at least two characters.</p>
      ) : (
        <ResourceState loading={loading} error={error} />
      )}
      {!loading && !error && items?.length === 0 ? (
        <p className={styles.empty}>No visible members found.</p>
      ) : null}
      <div className={styles.list}>
        {items?.map((member) => (
          <button
            type="button"
            className={styles.member}
            key={member.id}
            onClick={() => onSelect(member)}
          >
            <UserRound aria-hidden="true" size={18} />
            <span>
              <strong>@{member.username}</strong>
              <small>{member.displayName ?? "DSS member"}</small>
            </span>
            {member.isOnline ? <i title="Online" /> : null}
          </button>
        ))}
      </div>
    </DialogShell>
  );
}

function DialogShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={onClose}>
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Закрити">
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function SearchField({
  value,
  onChange,
  label,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  autoFocus?: boolean;
}) {
  return (
    <label className={styles.search}>
      <Search aria-hidden="true" size={16} />
      <span className={styles.srOnly}>{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        autoFocus={autoFocus}
      />
    </label>
  );
}

function ResourceState({
  loading,
  error,
}: {
  loading: boolean;
  error?: string;
}) {
  if (loading) return <p className={styles.empty}>Шукаємо…</p>;
  if (error) return <p className={styles.error}>{error}</p>;
  return null;
}

/** The picker selects references, never storage URLs. Coordinates beat cargo leaks. */
