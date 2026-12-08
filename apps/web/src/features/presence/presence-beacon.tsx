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

import { useEffect } from "react";

export const PRESENCE_INTERVAL_MS = 4 * 60 * 1000;

export function PresenceBeacon() {
  useEffect(() => {
    // A framed document (the Design Studio preview) is not a separate visit.
    if (window.self !== window.top) return;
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
  }, []);
  return null;
}
