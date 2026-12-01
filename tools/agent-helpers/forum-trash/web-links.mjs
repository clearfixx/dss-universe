// One-off: journal links on the moderator pages and the retention card.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/web/src/", import.meta.url);
function edit(path, from, to) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(path + ": missing " + from);
  const next = text.replace(from, () => to);
  writeFileSync(url, crlf ? next.replaceAll("\n", "\r\n") : next);
}
const overview = "app/community/moderation/page.tsx";
edit(overview, `                {sanctions === "DENIED" ? null : (
                  <li>`, `                <li>
                  <Link
                    href="/community/moderation/journal"
                    className="text-slate-200 hover:text-white hover:underline"
                  >
                    Журнал модерації
                  </Link>
                </li>
                {sanctions === "DENIED" ? null : (
                  <li>`);
const sanctions = "app/community/moderation/sanctions/page.tsx";
edit(sanctions, `const SOON_TABS = ["Теми", "Дописи", "Користувачі", "Система"] as const;`, `const JOURNAL_TABS = [
  { label: "Усі події", href: "/community/moderation/journal" },
  { label: "Теми", href: "/community/moderation/journal?kind=TOPICS" },
  { label: "Дописи", href: "/community/moderation/journal?kind=POSTS" },
] as const;`);
edit(sanctions, `          {SOON_TABS.map((label) => (
            <span
              key={label}
              title="Скоро"
              aria-disabled="true"
              className="inline-flex h-11 shrink-0 items-center px-4 text-sm text-slate-500"
            >
              {label}
            </span>
          ))}`, `          {JOURNAL_TABS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="inline-flex h-11 shrink-0 items-center px-4 text-sm text-slate-400 hover:text-white"
            >
              {item.label}
            </Link>
          ))}`);
edit(sanctions, ` * Needs moderation.sanctions.view; everyone else gets the ordinary 404.
 * Other journal tabs (topics, posts, users, system) and export have no
 * contract yet and stay «скоро».`, ` * Needs moderation.sanctions.view; everyone else gets the ordinary 404.
 * Forum events and their export live on the journal page.`);
console.log("links added");
