/**
 * Cross-tab notification for administrative elevation changes. The server is
 * the authority; this only prompts other tabs to re-read it. No timer is used.
 */
export const ADMIN_ELEVATION_CHANNEL = "dss-admin-elevation";

export function announceAdminElevationChange(): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(ADMIN_ELEVATION_CHANNEL);
  channel.postMessage("changed");
  channel.close();
}
