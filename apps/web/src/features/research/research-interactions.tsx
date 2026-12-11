"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type {
  ResearchInteractionsQuery,
  ResearchRepliesQuery,
} from "@/gql/graphql";

import { createResearchComment, setResearchVote } from "./research-actions";

export function ResearchInteractions({
  targetId,
  path,
  viewer,
  allowComments,
  allowRating,
  initial,
  commentsPage,
  selectedThread,
  replies,
  replyPage,
}: {
  targetId: string;
  path: string;
  viewer: boolean;
  allowComments: boolean;
  allowRating: boolean;
  initial: ResearchInteractionsQuery;
  commentsPage: number;
  selectedThread: string | null;
  replies: ResearchRepliesQuery["commentsForTarget"] | null;
  replyPage: number;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const reaction = initial.reactionSummary;
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const vote = (kind: "UPVOTE" | "DOWNVOTE") =>
    startTransition(async () => {
      try {
        await setResearchVote(
          targetId,
          reaction.viewerReaction === kind ? null : kind,
          path,
        );
        setMessage(null);
        router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Оцінку не збережено.",
        );
      }
    });
  const comment = () =>
    startTransition(async () => {
      try {
        await createResearchComment(
          targetId,
          body,
          path,
          selectedThread ?? undefined,
        );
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
      className="space-y-6 border-t border-border pt-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Обговорення</h2>
        <span className="text-sm text-muted-foreground">
          Коментарів: {initial.commentsForTarget.total}
        </span>
      </div>
      <div className="flex items-center gap-2" aria-label="Оцінка статті">
        <Button
          variant="outline"
          disabled={!viewer || !allowRating || pending}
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
          disabled={!viewer || !allowRating || pending}
          onClick={() => vote("DOWNVOTE")}
          aria-pressed={reaction.viewerReaction === "DOWNVOTE"}
        >
          − {reaction.downvotes}
        </Button>
      </div>
      {initial.commentsForTarget.items.length ? (
        <ul className="space-y-3">
          {initial.commentsForTarget.items.map((item) => (
            <li key={item.id} className="rounded-xl border border-border p-4">
              <p className="text-xs text-muted-foreground">
                {item.authorUsername} ·{" "}
                {new Date(String(item.createdAt)).toLocaleDateString("uk-UA")}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-foreground">
                {item.isDeleted ? "Коментар видалено." : item.body}
              </p>
              <Link
                href={`${path}?commentsPage=${commentsPage}&thread=${encodeURIComponent(item.id)}`}
                className="mt-2 inline-block text-sm text-link hover:underline"
              >
                {selectedThread === item.id
                  ? "Показано відповіді"
                  : "Переглянути відповіді"}
              </Link>
              {selectedThread === item.id && replies ? (
                <div className="mt-4 space-y-3 border-l border-border pl-4">
                  {replies.items.length ? (
                    replies.items.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-lg border border-border p-3"
                      >
                        <p className="text-xs text-muted-foreground">
                          {reply.authorUsername} ·{" "}
                          {new Date(String(reply.createdAt)).toLocaleDateString(
                            "uk-UA",
                          )}
                        </p>
                        <p className="mt-2 whitespace-pre-wrap">
                          {reply.isDeleted ? "Коментар видалено." : reply.body}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Відповідей ще немає.
                    </p>
                  )}
                  {replyPage > 1 ? (
                    <Link
                      href={`${path}?commentsPage=${commentsPage}&thread=${encodeURIComponent(item.id)}&replyPage=${replyPage - 1}`}
                      className="text-sm text-link"
                    >
                      Попередні відповіді
                    </Link>
                  ) : null}
                  {replyPage < replies.totalPages ? (
                    <Link
                      href={`${path}?commentsPage=${commentsPage}&thread=${encodeURIComponent(item.id)}&replyPage=${replyPage + 1}`}
                      className="ml-4 text-sm text-link"
                    >
                      Наступні відповіді
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Коментарів поки немає.</p>
      )}
      <nav
        aria-label="Сторінки коментарів"
        className="flex gap-4 text-sm text-link"
      >
        {commentsPage > 1 ? (
          <Link href={`${path}?commentsPage=${commentsPage - 1}`}>
            Попередні коментарі
          </Link>
        ) : null}
        {commentsPage * 20 < initial.commentsForTarget.total ? (
          <Link href={`${path}?commentsPage=${commentsPage + 1}`}>
            Наступні коментарі
          </Link>
        ) : null}
      </nav>
      {viewer && allowComments ? (
        <div className="space-y-2">
          <label htmlFor="research-comment" className="text-sm font-medium">
            {selectedThread ? "Ваша відповідь" : "Ваш коментар"}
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
      ) : !viewer ? (
        <p className="text-sm text-muted-foreground">
          Увійдіть, щоб коментувати або оцінити статтю.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Коментарі для цієї статті вимкнено.
        </p>
      )}
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </section>
  );
}
