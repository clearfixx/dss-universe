/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-post-files.tsx
 *
 * 🎯 Purpose:
 * The attached files block at the bottom of a post (owner 2026-11-29): a
 * type icon or thumbnail, name, type, size, checksums and the download.
 *
 * ⚠️ Important:
 * The API lists only files the viewer may see and gives guests no download
 * link; this block only presents what arrived.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import {
  Check,
  Copy,
  Download,
  LockKeyhole,
  LockKeyholeOpen,
  Paperclip,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FileIcon, defaultStyles } from "react-file-icon";

import type { ForumPostFieldsFragment } from "@/gql/graphql";

import { forumFileUrl } from "./forum-file-url";

type PostFile = ForumPostFieldsFragment["attachments"][number];

const formatter = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 });

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 ** 2) return `${formatter.format(bytes / 1024)} КБ`;
  return `${formatter.format(bytes / 1024 ** 2)} МБ`;
}

const TYPE_NAMES: Record<string, string> = {
  pdf: "PDF-документ",
  zip: "ZIP-архів",
  txt: "Текстовий файл",
  md: "Markdown",
  jpg: "Зображення JPEG",
  jpeg: "Зображення JPEG",
  png: "Зображення PNG",
  webp: "Зображення WebP",
};

export function fileTypeName(extension: string): string {
  const key = extension.toLowerCase();
  return TYPE_NAMES[key] ?? `Файл ${key.toUpperCase()}`;
}

function TypeIcon({ extension }: { extension: string }) {
  const key = extension.toLowerCase();
  const styles = defaultStyles as Record<string, object | undefined>;
  return (
    <span className="block w-10" aria-hidden="true">
      <FileIcon extension={key} {...(styles[key] ?? {})} />
    </span>
  );
}

function Checksum({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Without clipboard access the value stays selectable.
    }
  };
  return (
    <div className="flex items-start gap-2">
      <dt className="w-16 shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 flex-1 break-all font-mono text-slate-300">
        {value}
      </dd>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Скопіювати ${label}`}
        className="shrink-0 rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
      >
        {copied ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

const REQUIREMENTS: Record<string, string> = {
  ACCOUNT_AGE_DAYS: "вік акаунта",
  COMMENTS: "коментарі",
  FORUM_POSTS: "теми на форумі",
  PUBLICATIONS: "публікації",
  REPUTATION: "репутація",
  GROUP: "група користувачів",
};

type GateNode = {
  type?: string;
  attrs?: { mediaId?: unknown; gateId?: unknown; unmet?: unknown };
  content?: GateNode[];
};

/** Which files carry conditions: opened ones by file id, locked ones listed. */
export function forumFileGates(documentJson: string | null | undefined) {
  const opened = new Set<string>();
  const locked: string[][] = [];
  const visit = (node: GateNode): void => {
    if (node.type === "attachment" && typeof node.attrs?.gateId === "string") {
      if (typeof node.attrs.mediaId === "string") {
        opened.add(node.attrs.mediaId);
      } else {
        const unmet = Array.isArray(node.attrs.unmet) ? node.attrs.unmet : [];
        locked.push(unmet.map(String));
      }
    }
    node.content?.forEach(visit);
  };
  if (documentJson) {
    try {
      const parsed = JSON.parse(documentJson) as { content?: GateNode };
      if (parsed.content) visit(parsed.content);
    } catch {
      // An unreadable document has no files to describe.
    }
  }
  return { opened, locked };
}

export function ForumPostFiles({
  files,
  documentJson,
}: {
  files: readonly PostFile[];
  documentJson?: string | null;
}) {
  // Pictures placed in the text are already shown there.
  const attached = files.filter((file) => file.attached);
  const { opened, locked } = forumFileGates(documentJson);
  const count = attached.length + locked.length;
  if (!count) return null;
  return (
    <section
      aria-label="Вкладені файли"
      className="rounded-xl border border-white/10 bg-white/[0.02]"
    >
      <h4 className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-sm font-semibold text-slate-200">
        <Paperclip className="size-4" aria-hidden="true" />
        Вкладені файли ({count})
      </h4>
      <ul className="divide-y divide-white/10">
        {attached.map((file) => (
          <li key={file.mediaId} className="flex flex-wrap gap-3 px-4 py-3">
            <div className="flex w-14 shrink-0 items-start justify-center">
              {file.previewUrl ? (
                // The file lives on the API origin with its own cache rules.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={forumFileUrl(file.previewUrl)}
                  alt=""
                  loading="lazy"
                  className="size-14 rounded-md object-cover"
                />
              ) : (
                <TypeIcon extension={file.extension} />
              )}
            </div>
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-all text-sm font-medium text-slate-100">
                {file.filename}
              </p>
              <p className="text-xs text-slate-400">
                {fileTypeName(file.extension)} · {formatFileSize(file.size)}
              </p>
              {opened.has(file.mediaId) ? (
                <p className="flex items-center gap-1 text-xs text-violet-300">
                  <LockKeyholeOpen className="size-3" aria-hidden="true" />
                  Прихований файл, вам відкритий
                </p>
              ) : null}
              <details className="mt-1 text-xs">
                <summary className="cursor-pointer text-slate-400 hover:text-slate-200">
                  MD5 та SHA256
                </summary>
                <dl className="mt-1 space-y-1">
                  {file.checksumMd5 ? (
                    <Checksum label="MD5" value={file.checksumMd5} />
                  ) : null}
                  <Checksum label="SHA256" value={file.checksumSha256} />
                </dl>
              </details>
            </div>
            <div className="self-center">
              {file.downloadUrl ? (
                <a
                  href={forumFileUrl(file.downloadUrl)}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm text-slate-200 hover:border-violet-400/40"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Завантажити
                </a>
              ) : (
                <Link
                  href="/login"
                  className="text-sm text-violet-300 hover:underline"
                >
                  Увійдіть, щоб завантажити
                </Link>
              )}
            </div>
          </li>
        ))}
        {locked.map((unmet, index) => (
          <li key={`locked-${index}`} className="flex gap-3 px-4 py-3">
            <div className="flex w-14 shrink-0 items-start justify-center">
              <LockKeyhole
                className="size-8 text-violet-300"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-100">
                Прихований файл
              </p>
              <p className="text-xs text-slate-400">
                {unmet.length
                  ? `Не виконано умови: ${unmet
                      .map((kind) => REQUIREMENTS[kind] ?? "умова автора")
                      .join(", ")}.`
                  : "Відкриється, коли виконаєте умови автора."}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
