"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ResearchInteractionsQuery } from "@/gql/graphql";

import { createResearchComment, setResearchVote } from "./research-actions";

export function ResearchInteractions({
  targetId,
  path,
  viewer,
  initial,
}: {
  targetId: string;
  path: string;
  viewer: boolean;
  initial: ResearchInteractionsQuery;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [reaction, setReaction] = useState(initial.reactionSummary);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const vote = (kind: "UPVOTE" | "DOWNVOTE") =>
    startTransition(async () => {
      try {
        const next = await setResearchVote(
          targetId,
          reaction.viewerReaction === kind ? null : kind,
          path,
        );
        if (next) setReaction(next);
        setMessage(null);
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Оцінку не збережено.",
        );
      }
    });
  const comment = () =>
    startTransition(async () => {
      try {
        await createResearchComment(targetId, body, path);
        setBody("");
        setMessage(null);
        router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Коментар не надіслано.",
        );
      }
    });
  return (
    <section
      aria-label="Обговорення статті"
      className="space-y-6 border-t border-white/10 pt-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Обговорення</h2>
        <span className="text-sm text-slate-400">
          Коментарів: {initial.commentsForTarget.total}
        </span>
      </div>
      <div className="flex items-center gap-2" aria-label="Оцінка статті">
        <Button
          variant="outline"
          disabled={!viewer || pending}
          onClick={() => vote("UPVOTE")}
          aria-pressed={reaction.viewerReaction === "UPVOTE"}
        >
          + {reaction.upvotes}
        </Button>
        <span
          className="min-w-8 text-center text-sm"
          aria-label="Загальна оцінка"
        >
          {reaction.score}
        </span>
        <Button
          variant="outline"
          disabled={!viewer || pending}
          onClick={() => vote("DOWNVOTE")}
          aria-pressed={reaction.viewerReaction === "DOWNVOTE"}
        >
          − {reaction.downvotes}
        </Button>
      </div>
      {initial.commentsForTarget.items.length ? (
        <ul className="space-y-3">
          {initial.commentsForTarget.items.map((item) => (
            <li key={item.id} className="rounded-xl border border-white/10 p-4">
              <p className="text-xs text-slate-500">
                Учасник {String(item.authorId).slice(0, 8)} ·{" "}
                {new Date(String(item.createdAt)).toLocaleDateString("uk-UA")}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-slate-200">
                {item.isDeleted ? "Коментар видалено." : item.body}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-400">Коментарів поки немає.</p>
      )}
      {viewer ? (
        <div className="space-y-2">
          <label htmlFor="research-comment" className="text-sm font-medium">
            Ваш коментар
          </label>
          <Textarea
            id="research-comment"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={5000}
            rows={3}
          />
          <Button onClick={comment} disabled={pending || !body.trim()}>
            Коментувати
          </Button>
        </div>
      ) : (
        <p className="text-sm text-slate-400">
          Увійдіть, щоб коментувати або оцінити статтю.
        </p>
      )}
      {message ? (
        <p role="alert" className="text-sm text-rose-300">
          {message}
        </p>
      ) : null}
    </section>
  );
}
