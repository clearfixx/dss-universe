/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/settings/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Налаштування (groups: Загальні, Безпека, Реєстрація,
 * Системна пошта, …).
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { SiteSettingsPage } from "@/features/command-deck/site-settings-page";

export const metadata: Metadata = {
  title: "Налаштування | Command Deck",
};

export default async function CommandDeckSettingsPage() {
  if (!(await loadAdminCommandDeckAccess())) notFound();

  return (
    <CommandDeckFrame
      breadcrumbs={[
        { href: "/command-deck", label: "Command Deck" },
        { label: "Налаштування" },
      ]}
    >
      <SiteSettingsPage />
    </CommandDeckFrame>
  );
}
