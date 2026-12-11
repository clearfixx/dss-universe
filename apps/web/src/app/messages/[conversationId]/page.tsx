import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { DesignScope } from "@/components/ui/design-scope";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  hideConversation,
  reportMessageForm,
  setConversationMuted,
} from "@/features/messages/message-actions";
import {
  loadConversation,
  loadMessages,
} from "@/features/messages/message-data";
import { MessageComposer } from "@/features/messages/message-composer";
import { ConversationLive } from "@/features/messages/conversation-live";

export const metadata: Metadata = { title: "Розмова | DSS Universe" };

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ conversationId: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  const viewer = await loadSessionViewer();
  if (!viewer) redirect("/login?returnTo=%2Fmessages");
  const { conversationId } = await params;
  const before = Number((await searchParams).before);
  const beforeSequence =
    Number.isSafeInteger(before) && before > 0 ? before : undefined;
  const [conversation, page] = await Promise.all([
    loadConversation(conversationId),
    loadMessages(conversationId, beforeSequence),
  ]);
  const latestSequence = Math.max(
    0,
    ...page.items.map((item) => item.sequence),
  );
  return (
    <DssApplicationShell
      pageTitle={{ pathname: "/messages", title: "Розмова" }}
      breadcrumbs={[
        { label: "Повідомлення", href: "/messages" },
        { label: `@${conversation.otherUsername}` },
      ]}
    >
      <DesignScope revision="kanagawa">
        <main className="mx-auto max-w-3xl space-y-5">
          <ConversationLive
            conversationId={conversationId}
            unread={beforeSequence ? 0 : conversation.unread}
            throughSequence={latestSequence}
          />
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link
                href="/messages"
                className="text-sm text-link hover:underline"
              >
                ← Усі розмови
              </Link>
              <h1 className="text-2xl font-bold">
                @{conversation.otherUsername}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <form
                action={setConversationMuted.bind(
                  null,
                  conversationId,
                  !conversation.muted,
                )}
              >
                <button
                  type="submit"
                  className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {conversation.muted
                    ? "Увімкнути сповіщення"
                    : "Вимкнути сповіщення"}
                </button>
              </form>
              <form action={hideConversation.bind(null, conversationId)}>
                <button
                  type="submit"
                  className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Прибрати зі списку
                </button>
              </form>
            </div>
          </header>
          <section aria-label="Повідомлення" className="space-y-3">
            {page.items.length ? (
              <ol className="flex flex-col-reverse gap-3">
                {page.items.map((item) => (
                  <li
                    key={item.id}
                    className={`max-w-[90%] rounded-card border border-border p-4 sm:max-w-[75%] ${item.senderId === viewer.id ? "self-end bg-secondary" : "self-start bg-card"}`}
                  >
                    <p className="text-xs text-muted-foreground">
                      {item.senderId === viewer.id
                        ? "Ви"
                        : `@${conversation.otherUsername}`}{" "}
                      ·{" "}
                      {new Date(String(item.createdAt)).toLocaleString("uk-UA")}
                    </p>
                    {item.body ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                        {item.body}
                      </p>
                    ) : null}
                    {item.attachments.length ? (
                      <ul
                        aria-label="Файли повідомлення"
                        className="mt-3 space-y-1"
                      >
                        {item.attachments.map((file) => (
                          <li key={file.mediaId}>
                            <a
                              href={`/messages/files/${encodeURIComponent(item.id)}/${encodeURIComponent(file.mediaId)}`}
                              className="text-sm text-link underline"
                              rel="nofollow"
                            >
                              {file.filename}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {item.senderId !== viewer.id ? (
                      <details className="mt-3 text-xs">
                        <summary className="cursor-pointer text-muted-foreground">
                          Поскаржитися
                        </summary>
                        <form
                          action={reportMessageForm.bind(null, item.id)}
                          className="mt-2 space-y-2"
                        >
                          <label className="block">
                            Причина
                            <select
                              name="category"
                              className="mt-1 block w-full rounded-md border border-border bg-background p-2"
                            >
                              <option value="SPAM">Спам</option>
                              <option value="HARASSMENT">Переслідування</option>
                              <option value="MISINFORMATION">
                                Дезінформація
                              </option>
                              <option value="ILLEGAL">Незаконний вміст</option>
                              <option value="OTHER">Інше</option>
                            </select>
                          </label>
                          <label className="block">
                            Пояснення
                            <textarea
                              name="reason"
                              required
                              maxLength={2000}
                              className="mt-1 block w-full rounded-md border border-border bg-background p-2"
                            />
                          </label>
                          <button
                            type="submit"
                            className="rounded-md border border-border px-3 py-2 text-xs hover:bg-secondary"
                          >
                            Надіслати скаргу
                          </button>
                        </form>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rounded-card border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                Повідомлень поки немає.
              </p>
            )}
            {page.nextBeforeSequence ? (
              <Link
                href={`/messages/${encodeURIComponent(conversationId)}?before=${page.nextBeforeSequence}`}
                className="inline-block rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary"
              >
                Старіші повідомлення
              </Link>
            ) : null}
          </section>
          {!beforeSequence ? (
            <MessageComposer recipientId={conversation.otherUserId} />
          ) : null}
        </main>
      </DesignScope>
    </DssApplicationShell>
  );
}
