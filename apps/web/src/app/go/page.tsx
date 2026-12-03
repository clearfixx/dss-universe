import type { Metadata } from "next";
import Link from "next/link";

import { DssApplicationShell } from "@/components/shell/session-application-shell";

export const metadata: Metadata = {
  title: "Перехід на зовнішній сайт",
  robots: { index: false, follow: false },
};

/** Only web addresses are offered; anything else is refused, never followed. */
function externalTarget(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

export default async function GoPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const { url } = await searchParams;
  const target = externalTarget(url);
  return (
    <DssApplicationShell>
      <div className="mx-auto max-w-2xl space-y-4">
        {target ? (
          <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/60 p-6">
            <h1 className="text-2xl font-semibold">
              Ви переходите на зовнішній сайт
            </h1>
            <p className="break-all text-sm text-slate-400">{target.href}</p>
            <p className="text-sm text-slate-400">
              DSS не відповідає за зміст зовнішніх сайтів.
            </p>
            <a
              href={target.href}
              rel="nofollow noopener noreferrer"
              className="inline-flex rounded-md border border-white/10 px-4 py-2 text-sm font-medium text-cyan-300 hover:bg-white/5"
            >
              Перейти
            </a>
            <div>
              <Link href="/" className="text-sm text-cyan-300 hover:underline">
                Залишитися на DSS
              </Link>
            </div>
          </section>
        ) : (
          <section
            role="alert"
            className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-6 text-amber-200"
          >
            <h1 className="font-semibold">Адресу не розпізнано</h1>
            <p className="text-sm">
              Посилання має починатися з https:// або http://.
            </p>
          </section>
        )}
      </div>
    </DssApplicationShell>
  );
}
