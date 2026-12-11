/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/locale-action.ts
 *
 * 🎯 Purpose:
 * Server action that stores the visitor's interface locale in the dss_locale
 * cookie. Used by guests and authenticated users alike.
 *
 * ⚠️ Important:
 * • The input is canonicalized and checked against the active locales on the server.
 * • An inactive or invalid value is rejected; the cookie is not written.
 * • The cookie is HttpOnly. The render reads it again through request.ts, which
 *   also falls back to uk if the chosen locale was deactivated later.
 * • The return path is validated by safeReturnPath.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createPageLocalization } from "./catalog-source";
import {
  canonicalizeSelection,
  localeCookieOptions,
  safeReturnPath,
  type SelectionResult,
} from "./locale-selection";

export type LocaleChangeResult = SelectionResult;

/** Pure part of the action, with its dependencies injected for tests. */
export async function applyLocaleChoice(
  input: unknown,
  activeLocales: () => Promise<string[]>,
  writeCookie: (
    name: string,
    value: string,
    options: ReturnType<typeof localeCookieOptions>,
  ) => void,
  secure: boolean,
): Promise<LocaleChangeResult> {
  let active: string[];
  try {
    active = await activeLocales();
  } catch {
    return { ok: false, reason: "not-active" };
  }
  const result = canonicalizeSelection(input, active);
  if (!result.ok) return result;
  const options = localeCookieOptions(secure);
  writeCookie(options.name, result.locale, options);
  return result;
}

export async function setLocale(formData: FormData): Promise<void> {
  const page = createPageLocalization();
  const store = await cookies();
  const result = await applyLocaleChoice(
    formData.get("locale"),
    () => page.activeLocales(),
    (name, value, options) => {
      store.set(name, value, options);
    },
    process.env.NODE_ENV === "production",
  );
  // On rejection the visitor stays on the same page with the previous locale.
  void result;
  redirect(safeReturnPath(formData.get("returnTo")));
}
