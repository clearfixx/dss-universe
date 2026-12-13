"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { ADMIN_ELEVATION_CHANNEL } from "@/features/admin-elevation/admin-elevation-sync";

/**
 * Re-reads the server elevation state when another tab changes it, and when this
 * tab becomes visible again. No browser timer decides expiry: the server does.
 */
export function AdminElevationSync() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => router.refresh();
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(ADMIN_ELEVATION_CHANNEL)
        : null;
    channel?.addEventListener("message", refresh);
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      channel?.close();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  return null;
}
