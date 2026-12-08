import type { PrototypeMetadata } from "../types";

export const communityHubHeroMetadata: PrototypeMetadata = {
  id: "community-hub-hero",
  title: "Community Hub — Hero & Welcome",
  description:
    "Design study, Revision 03: the Community Hub Overview (App Shell context, welcome banner, categories, activity, moderation queue, side lists, Who online, Community Pulse, footer). Fixtures only; not a production migration.",
  module: "community-hub",
  version: "0.2.0",
  status: "draft",
  scenarios: [
    { id: "default", label: "Admin", description: "Administrator, announcement shown, all blocks" },
    { id: "member", label: "Member", description: "Member: no moderation queue" },
    { id: "guest", label: "Guest", description: "Signed-out fixture state: no personal blocks" },
    { id: "no-announcement", label: "No announcement", description: "Banner without a notice" },
    { id: "empty-queue", label: "Empty moderation queue", description: "All queues are zero" },
    { id: "long-content", label: "Long content", description: "Long name, titles and large numbers" },
    { id: "online-empty", label: "Empty online", description: "Nobody online (0 / 0)" },
    { id: "members-only", label: "Members only", description: "Only registered users online" },
    { id: "guests-only", label: "Guests only", description: "Only guests online" },
    { id: "no-birthdays", label: "No birthdays", description: "No birthdays today" },
  ],
  viewports: ["mobile", "tablet", "laptop", "desktop", "full"],
  specPath: "docs/design/prototypes/COMMUNITY_HUB_HERO.md",
};
