import type { PrototypeMetadata } from "../types";

export const communityHubHeroMetadata: PrototypeMetadata = {
  id: "community-hub-hero",
  title: "Community Hub — Hero & Welcome",
  description:
    "Design experiment: the Community Hub welcome banner inside an App Shell context (Navbar, Sidebar, Toolbar, Breadcrumbs) with a minimal forum context below it. Not a production migration.",
  module: "community-hub",
  version: "0.1.0",
  status: "draft",
  scenarios: [
    { id: "default", label: "Default", description: "Signed-in member, standard greeting, routine notice" },
    { id: "announcement", label: "Announcement", description: "Important community announcement" },
    { id: "no-announcement", label: "No announcement", description: "Hero without any notice" },
    { id: "guest", label: "Guest", description: "Signed-out visitor (fixture state only)" },
    { id: "long-content", label: "Long content", description: "Long names, titles and notice text" },
  ],
  viewports: ["mobile", "tablet", "laptop", "desktop", "full"],
  specPath: "docs/design/prototypes/COMMUNITY_HUB_HERO.md",
};
