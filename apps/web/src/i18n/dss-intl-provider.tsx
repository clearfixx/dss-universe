"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/dss-intl-provider.tsx
 *
 * 🎯 Purpose:
 * Client provider and hook for locale-aware translations. The payload comes from
 * the server render, so the same translators run on both sides.
 *
 * ⚠️ Important:
 * The translators are rebuilt only when the payload object changes. Changing
 * ICU arguments re-renders the message without rebuilding the catalog.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";

import {
  createDssTranslator,
  type DssPayload,
  type DssTranslate,
} from "./dss-translator";

type Runtime = { t: DssTranslate; scope(namespace: string): DssTranslate };

const DssContext = createContext<Runtime | null>(null);

export function DssIntlProvider({
  payload,
  children,
}: {
  payload: DssPayload;
  children: ReactNode;
}) {
  const runtime = useMemo(() => createDssTranslator(payload), [payload]);
  return <DssContext.Provider value={runtime}>{children}</DssContext.Provider>;
}

/** Translator for a namespace, e.g. useDssTranslations("news")("count", { count: 3 }). */
export function useDssTranslations(namespace?: string): DssTranslate {
  const runtime = useContext(DssContext);
  if (runtime === null) {
    throw new Error("useDssTranslations must be used inside DssIntlProvider");
  }
  return namespace === undefined ? runtime.t : runtime.scope(namespace);
}
