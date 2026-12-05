/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/news/categories/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Новини › Категорії.
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access. The API decides the
 * category rights (news.taxonomy.manage and the administrative role); a refusal
 * is shown as an access message, an outage as a retryable error. The page has
 * no loading.tsx: streaming above a 404 route would turn 404 into 200.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { loadNewsCategoryAdmin } from "@/features/command-deck/command-deck-data";
import { NewsCategoriesManager } from "@/features/command-deck/news-categories-manager";
import { toForumError } from "@/features/forum/forum-errors";

export const metadata: Metadata = {
  title: "Категорії новин | Command Deck",
};

const BREADCRUMBS = [
  { href: "/command-deck", label: "Command Deck" },
  { label: "Категорії новин" },
];

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <section role="alert" className="rounded-card border border-border bg-card p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      <Link href="/command-deck" className="mt-4 inline-block text-sm text-link hover:underline">
        Повернутися до Command Deck
      </Link>
    </section>
  );
}

export default async function NewsCategoriesPage() {
  if (!(await loadAdminCommandDeckAccess())) notFound();

  let data: Awaited<ReturnType<typeof loadNewsCategoryAdmin>>;
  try {
    data = await loadNewsCategoryAdmin();
  } catch (error) {
    const forbidden = toForumError(error).code === "ACCESS_DENIED";
    return (
      <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
        {forbidden ? (
          <Notice
            title="Недостатньо прав"
            text="Керувати категоріями новин можуть адміністратори або користувачі з правом керування категоріями."
          />
        ) : (
          <Notice
            title="Категорії тимчасово недоступні"
            text="Не вдалося завантажити категорії. Оновіть сторінку через хвилину."
          />
        )}
      </CommandDeckFrame>
    );
  }

  return (
    <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
      <NewsCategoriesManager categories={data.categories} audience={data.audience} />
    </CommandDeckFrame>
  );
}
