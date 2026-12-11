import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { DesignScope } from "@/components/ui/design-scope";
import { loadSessionViewer } from "@/features/auth/session-data";
import { searchMessageRecipients } from "@/features/messages/message-data";
import { MessageComposer } from "@/features/messages/message-composer";

export const metadata: Metadata = { title: "Нове повідомлення | DSS Universe" };

export default async function NewMessagePage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; recipientId?: string }>;
}) {
  const viewer = await loadSessionViewer();
  if (!viewer) redirect("/login?returnTo=%2Fmessages%2Fnew");
  const { search = "", recipientId } = await searchParams;
  const candidates = await searchMessageRecipients(search);
  const recipient = candidates.find((item) => item.id === recipientId);
  return (
    <DssApplicationShell
      pageTitle={{ pathname: "/messages", title: "Нове повідомлення" }}
      breadcrumbs={[
        { label: "Повідомлення", href: "/messages" },
        { label: "Нове повідомлення" },
      ]}
    >
      <DesignScope revision="kanagawa">
        <main className="mx-auto max-w-3xl space-y-5">
          <header>
            <Link
              href="/messages"
              className="text-sm text-link hover:underline"
            >
              ← Усі розмови
            </Link>
            <h1 className="mt-2 text-2xl font-bold">Нове повідомлення</h1>
          </header>
          <form action="/messages/new" className="flex flex-wrap gap-2">
            <label htmlFor="recipient-search" className="sr-only">
              Пошук учасника
            </label>
            <input
              id="recipient-search"
              name="search"
              defaultValue={search}
              minLength={2}
              placeholder="Ім’я учасника"
              className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2"
            />
            <button
              type="submit"
              className="rounded-md border border-border px-4 py-2 hover:bg-secondary"
            >
              Знайти
            </button>
          </form>
          {candidates.length ? (
            <section
              aria-label="Учасники"
              className="rounded-card border border-border bg-card p-4"
            >
              <ul className="space-y-2">
                {candidates
                  .filter((item) => item.id !== viewer.id)
                  .map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/messages/new?search=${encodeURIComponent(search)}&recipientId=${encodeURIComponent(item.id)}`}
                        className={`block rounded-md px-3 py-2 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring ${recipientId === item.id ? "bg-secondary" : ""}`}
                      >
                        {item.displayName || item.username}{" "}
                        <span className="text-sm text-muted-foreground">
                          @{item.username}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ) : search.trim().length >= 2 ? (
            <p className="text-sm text-muted-foreground">
              Учасників не знайдено.
            </p>
          ) : null}
          {recipient ? (
            <div className="space-y-3">
              <p className="text-sm">
                Кому: <strong>@{recipient.username}</strong>
              </p>
              <MessageComposer recipientId={recipient.id} />
            </div>
          ) : null}
        </main>
      </DesignScope>
    </DssApplicationShell>
  );
}
