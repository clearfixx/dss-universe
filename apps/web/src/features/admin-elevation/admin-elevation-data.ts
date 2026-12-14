import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/features/auth/session-contract";

import { adminGraphql } from "./admin-graphql";

/**
 * Elevation state for the current request. `forbidden` means the server denied
 * the account (permission or role), so the caller must not reveal the section.
 */
export type AdminElevationView =
  | { kind: "ok"; elevated: boolean; lockReason: string | null }
  | { kind: "forbidden" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

const STATUS = `query AdminElevationStatus {
  adminElevationStatus { elevated lockReason }
}`;

/** Read-only status: never extends the elevation (AS-03). Fails closed. */
export const loadAdminElevationView = cache(async (): Promise<AdminElevationView> => {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return { kind: "unauthenticated" };

  const result = await adminGraphql<{
    adminElevationStatus: { elevated: boolean; lockReason: string | null };
  }>(token, STATUS);
  if (result.ok) {
    return {
      kind: "ok",
      elevated: result.data.adminElevationStatus.elevated,
      lockReason: result.data.adminElevationStatus.lockReason,
    };
  }
  if (result.code === "FORBIDDEN") return { kind: "forbidden" };
  if (result.code === "UNAUTHENTICATED") return { kind: "unauthenticated" };
  return { kind: "unavailable" };
});
