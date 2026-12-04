/**
 * ===============================================================
 * ЁЯЪА DSS Universe
 * ---------------------------------------------------------------
 * ЁЯУж Module: Web Forum
 * ЁЯУД File: apps/web/src/features/forum/forum-post-card.tsx
 *
 * ЁЯОп Purpose:
 * One forum post in the owner-approved layout: author column, header with
 * #N and date, body, moderator note, attachments, the action bar, and the
 * rating column on the right (owner decision 2026-11-21).
 *
 * ⚠️ Important:
 * Hidden, deleted and purged posts arrive without content for ordinary
 * viewers; staff additionally receive the moderation reason.
 *
 * ЁЯЪА Build. Share. Grow.
 * ===============================================================
 */
import { CheckCircle2, EyeOff, Trash2, UserCog } from "lucide-react";
import Link from "next/link";

import type { ForumPostFieldsFragment } from "@/gql/graphql";

import { ForumDocument } from "./forum-document";
import { forumQuotedNumbers } from "./forum-quote-model";
import { canEditForumPost, forumMemberName } from "./forum-format";
import { ForumPostEditor } from "./forum-post-editor";
import { ForumPostHistory } from "./forum-post-history";
import { ForumSignature } from "./forum-signature";
import { ForumPostFiles } from "./forum-post-files";
import { ForumStaffNote } from "./forum-staff-note";
import { staffTagRoles } from "./forum-staff-tags-model";
import { ForumAuthorReputation } from "./forum-author-reputation";
import { ForumPostRating } from "./forum-post-rating";
import { ForumPostThanks } from "./forum-post-thanks";
import { ForumPostActionBar } from "./forum-post-action-bar";
import { ForumPostEditScope } from "./forum-post-edit-scope";

const dateFormatter = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "medium",
  timeStyle: "short",
});

const numberFormatter = new Intl.NumberFormat("uk-UA");
const joinedFormatter = new Intl.DateTimeFormat("uk-UA", {
  month: "short",
  year: "numeric",
});

const TOMBSTONE: Record<string, string> = {
  HIDDEN: "Допис приховано модератором.",
  DELETED: "Це повідомлення видалене.",
  PURGED: "Допис остаточно видалено адміністратором.",
};

function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return <>{letters || "?"}</>;
}

export function ForumPostCard({
  post,
  topicAuthorId,
  curatorId,
  curator = null,
  topicType = null,
  accepted,
  grouped = false,
  viewerId,
  canReply,
  path,
  topicId,
  abilities,
  topicState,
  topicTitle,
  allowsGatedContent = false,
  allowsAttachments = false,
  banRules = null,
}: {
  topicState: string;
  topicTitle: string;
  allowsGatedContent?: boolean;
  allowsAttachments?: boolean;
  /** Rules to ban for; null unless the viewer may ban accounts. */
  banRules?: ReadonlyArray<{ id: string; code: string; text: string }> | null;
  topicId: string;
  abilities: Readonly<{
    moderate: boolean;
    purge: boolean;
    acceptAnswer: boolean;
    staffRole?: string | null;
  }>;
  post: ForumPostFieldsFragment;
  topicAuthorId: string;
  curatorId: string | null;
  /** Named in the system notice of the first post. */
  curator?: { username: string; displayName?: string | null } | null;
  accepted: boolean;
  /** Type settings of the topic, edited with its first post. */
  topicType?: React.ComponentProps<typeof ForumPostEditor>["topic"];
  /** true inside the shared replies block, which draws the frame itself. */
  grouped?: boolean;
  viewerId: string | null;
  canReply: boolean;
  path: string;
}) {
  const name = forumMemberName(post.author);
  const own = viewerId !== null && post.author?.id === viewerId;
  const visible = post.state === "VISIBLE";
  const badges = [
    post.author?.id === topicAuthorId ? "Автор теми" : null,
    post.author?.id === curatorId ? "Куратор теми" : null,
  ].filter(Boolean) as string[];
  const rating = (
    <ForumPostRating
      postId={post.id}
      ratingUp={post.ratingUp}
      ratingDown={post.ratingDown}
      viewerVote={post.viewerVote ?? null}
      canVote={viewerId !== null && !own}
      disabledReason={
        viewerId === null
          ? "Увійдіть, щоб голосувати"
          : own
            ? "Свої дописи оцінювати не можна"
            : undefined
      }
      path={path}
    />
  );
  const reputation = post.author ? (
    <ForumAuthorReputation
      postId={post.id}
      authorId={post.author.id}
      authorName={name}
      reputation={post.author.stats.reputation}
      viewerId={viewerId}
      path={path}
    />
  ) : null;

  // Quotes written into the text show their own header; older posts only
  // remember the numbers.
  const embedded = post.documentJson
    ? forumQuotedNumbers(JSON.parse(post.documentJson))
    : [];
  const quotedElsewhere = post.quotedNumbers.filter(
    (number) => !embedded.includes(number),
  );

  const canEdit =
    visible &&
    Boolean(post.documentJson) &&
    canEditForumPost({
      viewerId,
      moderator: abilities.moderate,
      topicState,
      curatorId,
      post: {
        number: post.number,
        authorId: post.author?.id ?? null,
        createdAt: String(post.createdAt),
      },
    });

  return (
    <article
      id={`post-${post.number}`}
      aria-label={`Допис #${post.number}, ${name}`}
      className={`grid scroll-mt-24 sm:grid-cols-[10rem_minmax(0,1fr)] ${
        grouped ? "" : "overflow-hidden rounded-card border border-border"
      } ${
        accepted
          ? "bg-emerald-950/30 ring-1 ring-emerald-500/50 ring-inset"
          : visible
            ? "bg-card"
            : "bg-card/70"
      }`}
    >
      <aside className="flex items-start gap-3 p-3 sm:block sm:space-y-2 sm:border-r sm:border-border sm:p-4">
        <div className="flex items-center gap-2.5 sm:items-start">
          {post.author?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.author.avatarUrl}
              alt=""
              className="size-10 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/25 text-violet-100 text-sm font-bold"
            >
              <Initials name={name} />
            </span>
          )}
          <div className="min-w-0">
            {post.author ? (
              <Link
                href={`/profile/${post.author.username}`}
                className="block truncate text-sm font-semibold text-foreground hover:text-link"
              >
                {name}
              </Link>
            ) : (
              <span className="text-sm font-semibold text-muted-foreground">
                {name}
              </span>
            )}
            {post.author ? (
              <span className="block truncate text-xs text-muted-foreground">
                @{post.author.username}
              </span>
            ) : null}
          </div>
        </div>
        {badges.length || post.author ? (
          <div className="flex flex-wrap gap-1.5 sm:pl-[3.125rem]">
            {post.author ? (
              <span
                title="Рівень учасника"
                className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-200"
              >
                Рів. {post.author.stats.level}
              </span>
            ) : null}
            {post.author ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground sm:hidden">
                Реп.: {reputation}
              </span>
            ) : null}
            {badges.map((badge) => (
              <span
                key={badge}
                className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[11px] font-medium text-link"
              >
                {badge}
              </span>
            ))}
          </div>
        ) : null}
        {post.author ? (
          <dl className="hidden grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs text-muted-foreground sm:grid">
            <dt>Дописи:</dt>
            <dd className="text-foreground tabular-nums">
              {numberFormatter.format(post.author.stats.postCount)}
            </dd>
            <dt>Репутація:</dt>
            <dd>{reputation}</dd>
            <dt className="col-span-2 pt-0.5">
              На сайті з{" "}
              <span className="text-foreground">
                {joinedFormatter
                  .format(new Date(String(post.author.joinedAt)))
                  .replace(/s*р.$/, "")}
              </span>
            </dt>
          </dl>
        ) : null}
      </aside>

      <ForumPostEditScope canEdit={canEdit}>
        <div className="min-w-0 space-y-3 px-3 pb-3 sm:px-4 sm:pt-3.5">
          <header className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <a
              href={`#post-${post.number}`}
              className="font-medium text-foreground hover:text-white"
            >
              #{post.number}
            </a>
            <span aria-hidden="true">·</span>
            <time dateTime={String(post.createdAt)}>
              {dateFormatter.format(new Date(String(post.createdAt)))}
            </time>
            {post.editedAt ? <span>(відредаговано)</span> : null}
            {accepted ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Прийнята відповідь
              </span>
            ) : null}
            {post.replyToNumber ? (
              <a
                href={`#post-${post.replyToNumber}`}
                className="text-link hover:underline"
              >
                у відповідь на #{post.replyToNumber}
              </a>
            ) : null}
          </header>

          {post.autoHidden && post.documentJson ? (
            <p className="rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-400/30">
              Приховано за скаргами до перевірки модератором. Текст бачать лише
              автор і модератори.
            </p>
          ) : null}

          {visible && post.documentJson ? (
            <>
              {quotedElsewhere.length ? (
                <p className="text-xs text-muted-foreground">
                  Цитує{" "}
                  {quotedElsewhere.map((number) => (
                    <a
                      key={number}
                      href={`#post-${number}`}
                      className="mr-1 text-link hover:underline"
                    >
                      #{number}
                    </a>
                  ))}
                </p>
              ) : null}
              {canEdit ? (
                <ForumPostEditor
                  post={{ ...post, documentJson: post.documentJson }}
                  topicTitle={topicTitle}
                  topic={topicType}
                  path={path}
                  staffRoles={staffTagRoles(abilities.staffRole)}
                  allowsGatedContent={allowsGatedContent}
                  allowsAttachments={allowsAttachments}
                >
                  <ForumDocument
                    documentJson={post.documentJson}
                    files={post.attachments}
                  />
                </ForumPostEditor>
              ) : (
                <ForumDocument
                  documentJson={post.documentJson}
                  files={post.attachments}
                />
              )}
            </>
          ) : (
            <div
              className={`flex items-start gap-3 rounded-md p-3 text-sm ${
                post.state === "HIDDEN" || post.autoHidden
                  ? "bg-violet-500/10 text-violet-100 ring-1 ring-violet-500/30"
                  : "bg-rose-500/10 text-rose-100 ring-1 ring-rose-500/30"
              }`}
            >
              {post.state === "HIDDEN" || post.autoHidden ? (
                <EyeOff className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              ) : (
                <Trash2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">
                  {post.autoHidden
                    ? "Допис приховано за скаргами до перевірки модератором."
                    : (TOMBSTONE[post.state] ?? "Допис недоступний.")}
                </p>
                {post.moderation ? (
                  <p className="text-foreground">
                    Причина: {post.moderation.reason} ·{" "}
                    {dateFormatter.format(new Date(String(post.moderation.at)))}
                  </p>
                ) : null}
                {post.documentJson && abilities.moderate ? (
                  <details className="pt-2 text-foreground">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs text-foreground hover:bg-secondary">
                      Показати зміст
                    </summary>
                    <div className="mt-3 rounded-md border border-border bg-card p-3">
                      <ForumDocument
                        documentJson={post.documentJson}
                        files={post.attachments}
                      />
                    </div>
                  </details>
                ) : null}
              </div>
            </div>
          )}

          <ForumPostFiles
            postId={post.id}
            files={post.attachments}
            documentJson={post.documentJson}
          />

          {post.number === 1 && curator ? (
            <p className="flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm text-muted-foreground">
              <UserCog className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Куратор теми —{" "}
                <Link
                  href={`/profile/${curator.username}`}
                  className="font-medium text-link hover:underline"
                >
                  {forumMemberName(curator)}
                </Link>
              </span>
            </p>
          ) : null}

          {post.staffNotes.map((note) => (
            <ForumStaffNote key={note.id} note={note} />
          ))}

          {post.editedAt ? (
            <ForumPostHistory
              postId={post.id}
              postNumber={post.number}
              editor={post.lastEditor ?? null}
              editedAt={post.editedAt}
            />
          ) : null}

          {visible && post.documentJson ? (
            <ForumSignature text={post.authorSignature} />
          ) : null}

          {visible ? <div className="pt-1">{rating}</div> : null}

          <ForumPostActionBar
            topicId={topicId}
            post={post}
            abilities={abilities}
            curatorId={curatorId}
            viewerId={viewerId}
            isAccepted={accepted}
            path={path}
            canReply={canReply}
            signatureControl={post.signatureControl ?? null}
            signedIn={Boolean(viewerId)}
            canReport={Boolean(viewerId) && post.author?.id !== viewerId}
            ban={
              banRules && post.author && post.author.id !== viewerId
                ? {
                    authorId: post.author.id,
                    authorName: forumMemberName(post.author),
                    rules: banRules,
                  }
                : null
            }
          />

          {visible ? (
            <ForumPostThanks
              postId={post.id}
              thanks={post.thanks}
              canThank={viewerId !== null && !own && Boolean(post.documentJson)}
              path={path}
            />
          ) : null}
        </div>
      </ForumPostEditScope>
    </article>
  );
}
