"use client";

import { semanticTokens } from "@dss/design-system";
import { useMemo, useSyncExternalStore, type CSSProperties } from "react";

const names = [...Object.values(semanticTokens.color), "--input"];
const subscribe = () => () => {};
const readRoot = () => {
  const computed = getComputedStyle(document.documentElement);
  const next: Record<string, string> = {};
  for (const name of names) {
    const value = computed.getPropertyValue(name).trim();
    if (value) next[name] = value;
  }
  return JSON.stringify(next);
};

/**
 * The UI Kit is itself scoped, so an unscoped (legacy) preview re-applies the :root colour values it
 * reads at runtime. No production value is copied; the server snapshot is empty.
 */
export function useLegacyVariables(): CSSProperties {
  const json = useSyncExternalStore(subscribe, readRoot, () => "{}");
  return useMemo(() => JSON.parse(json) as CSSProperties, [json]);
}
