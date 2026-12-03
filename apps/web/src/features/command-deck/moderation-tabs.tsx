/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/moderation-tabs.tsx
 *
 * 🎯 Purpose:
 * Switches between the Command Deck moderation pages.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";

const TABS = [
  { id: "appeals", label: "Апеляції" },
  { id: "bans", label: "Чинні бани" },
  { id: "rules", label: "Правила спільноти" },
] as const;

export function ModerationTabs({
  active,
}: {
  active: (typeof TABS)[number]["id"];
}) {
  return (
    <nav
      aria-label="Розділи модерації"
      className="mb-5 flex flex-wrap gap-1 border-b border-border"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          href={`/command-deck/moderation/${tab.id}`}
          aria-current={tab.id === active ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-ring ${
            tab.id === active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
