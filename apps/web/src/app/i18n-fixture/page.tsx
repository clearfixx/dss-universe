/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization (E2E fixture)
 * 📄 File: apps/web/src/app/i18n-fixture/page.tsx
 *
 * 🎯 Purpose:
 * Isolated page for the LOC-03 browser and SSR checks. It is not linked from the
 * product UI and is not part of the production Navbar.
 *
 * ⚠️ Important:
 * Returns 404 unless the server runs with DSS_E2E_FIXTURES=1. Activation of
 * non-Ukrainian languages is not affected by this switch: the API gate stays in force.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { notFound } from "next/navigation";

import { getDssRuntime, getDssTranslations } from "@/i18n/dss-runtime.server";

import { CountProbe, LocaleForm } from "./fixture-client";

export default async function I18nFixturePage() {
  if (process.env.DSS_E2E_FIXTURES !== "1") notFound();

  const payload = await getDssRuntime();
  const t = await getDssTranslations("news");
  const plain = {
    count: t("count", { count: 3 }),
    role: t("role", { role: "admin" }),
    total: t("total", { total: 1234 }),
  };

  return (
    <main data-testid="fixture">
      <p data-testid="server-locale">{payload.locale}</p>
      <p data-testid="server-count">{plain.count}</p>
      <p data-testid="server-role">{plain.role}</p>
      <p data-testid="server-total">{plain.total}</p>
      <CountProbe />
      <LocaleForm />
    </main>
  );
}
