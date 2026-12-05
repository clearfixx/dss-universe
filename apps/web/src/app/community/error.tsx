"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/app/community/error.tsx
 *
 * 🎯 Purpose:
 * Retryable load error for Community Hub routes (P1 D02, mockup state 3):
 * «Оновити» re-fetches the segment, «Деталі» shows the error reference.
 *
 * ⚠️ Important:
 * Server errors reach the client only as a digest, never as a message.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { DesignScope } from "@/components/ui/design-scope";
import { AlertTriangle, Info, RotateCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ForumStatePanel } from "@/features/forum/forum-states";

export default function CommunityError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const [details, setDetails] = useState(false);
  return (
    <DesignScope revision="kanagawa" className="flex min-h-dvh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-lg rounded-card border border-border bg-card">
        <ForumStatePanel
          headingLevel={1}
          tone="danger"
          icon={<AlertTriangle />}
          title="Не вдалося завантажити сторінку"
          actions={
            <>
              <button
                type="button"
                onClick={() => retry()}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <RotateCw className="size-4" aria-hidden="true" />
                Оновити
              </button>
              <button
                type="button"
                aria-expanded={details}
                onClick={() => setDetails((open) => !open)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Info className="size-4" aria-hidden="true" />
                Деталі
              </button>
            </>
          }
        >
          <p role="alert">
            Сталася помилка під час отримання даних. Спробуй ще раз.
          </p>
          {details ? (
            <p className="mt-3 rounded-md bg-secondary px-3 py-2 text-left text-xs text-foreground">
              Код помилки: {error.digest ?? "немає"}. Якщо помилка повторюється,
              передай цей код адміністрації.{" "}
              <Link href="/community" className="text-link underline">
                До форуму
              </Link>
            </p>
          ) : null}
        </ForumStatePanel>
      </div>
    </DesignScope>
  );
}
