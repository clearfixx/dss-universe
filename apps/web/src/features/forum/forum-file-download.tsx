"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-file-download.tsx
 *
 * 🎯 Purpose:
 * The counted download of an attached file and, for the file owner and
 * administrators, the «Хто скачав файл» dialog (owner 2026-12-04).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Download, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  downloadForumFile,
  readForumFileDownloaders,
} from "./forum-file-actions";
import { forumFileUrl } from "./forum-file-url";

type Downloaders = Extract<
  Awaited<ReturnType<typeof readForumFileDownloaders>>,
  { ok: true }
>["data"];

const dateFormatter = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function ForumFileDownload({
  postId,
  mediaId,
  filename,
  count,
  canSeeDownloaders,
  ownedByViewer,
}: {
  postId: string;
  mediaId: string;
  filename: string;
  count: number;
  canSeeDownloaders: boolean;
  ownedByViewer: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState(0);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function download() {
    setError(null);
    start(async () => {
      const result = await downloadForumFile(postId, mediaId);
      if (!result.ok) return setError(result.error.message);
      // The owner's own downloads do not count.
      if (!ownedByViewer) setTaken((value) => value + 1);
      window.location.assign(forumFileUrl(result.data));
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={download}
        aria-label={`Завантажити ${filename}`}
      >
        <Download aria-hidden="true" />
        Завантажити
      </Button>
      <p className="text-xs text-slate-400">Завантажень: {count + taken}</p>
      {canSeeDownloaders ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
        >
          <Users aria-hidden="true" />
          Хто скачав файл
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          {open ? (
            <DownloaderList
              postId={postId}
              mediaId={mediaId}
              filename={filename}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Mounted per open, so the list is read fresh every time. */
function DownloaderList({
  postId,
  mediaId,
  filename,
}: {
  postId: string;
  mediaId: string;
  filename: string;
}) {
  const [data, setData] = useState<Downloaders | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void readForumFileDownloaders(postId, mediaId).then((result) => {
      if (!active) return;
      if (result.ok) setData(result.data);
      else setError(result.error.message);
    });
    return () => {
      active = false;
    };
  }, [postId, mediaId]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Хто скачав файл</DialogTitle>
        <DialogDescription className="break-all">{filename}</DialogDescription>
      </DialogHeader>
      {error ? (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      ) : !data ? (
        <p role="status" className="text-sm text-slate-400">
          Завантаження…
        </p>
      ) : data.total === 0 ? (
        <p className="text-sm text-slate-300">Файл ще ніхто не скачував.</p>
      ) : (
        <>
          <ul className="max-h-80 divide-y divide-white/10 overflow-y-auto text-sm">
            {data.items.map((item) => (
              <li
                key={item.userId}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                {item.member ? (
                  <Link
                    href={`/profile/${item.member.username}`}
                    className="text-violet-300 hover:underline"
                  >
                    {item.member.displayName ?? item.member.username}
                  </Link>
                ) : (
                  <span className="text-slate-400">Видалений акаунт</span>
                )}
                <span className="text-xs text-slate-400">
                  {dateFormatter.format(new Date(String(item.lastAt)))}
                  {item.count > 1 ? ` · разів: ${item.count}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {data.total > data.items.length ? (
            <p className="text-xs text-slate-400">
              Показано останніх {data.items.length} з {data.total}.
            </p>
          ) : null}
        </>
      )}
    </>
  );
}
