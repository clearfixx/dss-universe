import type { PrototypeMetadata } from "../types";

export const workspaceSmokeMetadata: PrototypeMetadata = {
  id: "workspace-smoke",
  title: "Workspace Smoke Prototype",
  description:
    "Technical prototype for the Design Studio itself: checks isolation, viewports, scopes and overlays with shared components. Not a design proposal.",
  module: "other",
  version: "0.1.0",
  status: "draft",
  scenarios: [
    { id: "default", label: "Default" },
    { id: "loading", label: "Loading", description: "Skeleton placeholders" },
    { id: "empty", label: "Empty", description: "No items" },
    { id: "error", label: "Error", description: "Failed to load" },
    { id: "long-content", label: "Long content", description: "Long names and descriptions" },
  ],
  viewports: ["mobile", "tablet", "laptop", "desktop", "full"],
};
