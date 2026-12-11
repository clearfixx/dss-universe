import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { DesignScope } from "@/components/ui/design-scope";
import { loadSessionViewer } from "@/features/auth/session-data";
import { loadConversations } from "@/features/messages/message-data";

export const metadata: Metadata = {
  title: "Приватні повідомлення | DSS Universe",
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ after?: string }>;
}) {
  if (!(await loadSessionViewer())) redirect("/login?returnTo=%2Fmessages");
  const list = await loadConversations((await searchParams).after);
  return (
    <DssApplicationShell
      pageTitle={{ pathname: "/messages", title: "Повідомлення" }}
      breadcrumbs={[{ label: "Повідомлення" }]}
    >
      <DesignScope revision="kanagawa">
        <main className="mx-auto max-w-3xl space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Приватні повідомлення</h1>
              <p className="text-sm text-muted-foreground">
                Розмови доступні лише їхнім учасникам.
              </p>
            </div>
            <Link
              href="/messages/new"
              className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
            >
              Нове повідомлення
            </Link>
          </header>
          <section
            aria-label="Розмови"
            className="overflow-hidden rounded-card border border-border bg-card"
          >
            {list.items.length ? (
              <ul>
                {list.items.map((item) => (
                  <li
                    key={item.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <Link
                      href={`/messages/${encodeURIComponent(item.id)}`}
                      className="flex items-center gap-3 p-4 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          @{item.otherUsername}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(String(item.updatedAt)).toLocaleString(
                            "uk-UA",
                          )}
                          {item.muted ? " · Без сповіщень" : ""}
                        </span>
                      </span>
                      {item.unread ? (
                        <span
                          className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground"
                          aria-label={`Непрочитаних: ${item.unread}`}
                        >
                          {item.unread}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-8 text-center text-sm text-muted-foreground">
                Розмов поки немає.
              </p>
            )}
          </section>
          {list.nextCursor ? (
            <Link
              href={`/messages?after=${encodeURIComponent(list.nextCursor)}`}
              className="inline-block rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary"
            >
              Старіші розмови
            </Link>
          ) : null}
        </main>
      </DesignScope>
    </DssApplicationShell>
  );
}
