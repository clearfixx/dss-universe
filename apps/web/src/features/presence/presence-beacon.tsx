/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Presence
 * 📄 File: apps/web/src/features/presence/presence-beacon.tsx
 *
 * 🎯 Purpose:
 * Tells the platform that somebody is looking at it, while the tab is
 * visible. The signal repeats before the five-minute presence expires.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export const PRESENCE_INTERVAL_MS = 4 * 60 * 1000;

/**
 * The standalone Design Studio prototype preview (`/command-deck/design/prototypes/<id>/preview`) is a test
 * document, not a visit: it sends no presence, whether it is framed by the viewer or opened in its own tab.
 * Every other page, framed or not, keeps the normal presence behaviour.
 */
const PROTOTYPE_PREVIEW_PATH = /^\/command-deck\/design\/prototypes\/[^/]+\/preview\/?$/;
export function isPrototypePreviewPath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && PROTOTYPE_PREVIEW_PATH.test(pathname);
}

export function PresenceBeacon() {
  const suppressed = isPrototypePreviewPath(usePathname());
  useEffect(() => {
    if (suppressed) return;
    let last = 0;
    const signal = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      void fetch("/presence", { method: "POST", keepalive: true }).catch(
        () => null,
      );
    };
    signal();
    const timer = window.setInterval(signal, PRESENCE_INTERVAL_MS);
    document.addEventListener("visibilitychange", signal);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", signal);
    };
  }, [suppressed]);
  return null;
}
