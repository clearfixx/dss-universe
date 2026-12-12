/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locale-action.ts
 *
 * 🎯 Purpose:
 * The only exports of this file are server actions callable from the client.
 *
 * ⚠️ Important:
 * • The active list is read authoritatively (no shared read, no stale data).
 * • On success the visitor is redirected to the validated return path.
 * • On failure the result is returned, so a future UI can show it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createPageLocalization } from "./catalog-source";
import {
  applyLocaleChoice,
  safeReturnPath,
  type LocaleChoiceResult,
} from "./locale-choice";

export async function setLocale(
  _previous: LocaleChoiceResult | null,
  formData: FormData,
): Promise<LocaleChoiceResult> {
  const page = createPageLocalization();
  const store = await cookies();
  const result = await applyLocaleChoice(
    formData.get("locale"),
    () => page.activeLocalesAuthoritative(),
    (name, value, options) => {
      store.set(name, value, options);
    },
    process.env.NODE_ENV === "production",
  );
  if (result.ok) {
    redirect(safeReturnPath(formData.get("returnTo")));
  }
  return result;
}
