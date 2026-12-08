/**
 * DSS Design Studio: prototype contract. Metadata lives in Git (no database);
 * the component is reached only through a typed lazy `load`, never by a path
 * taken from a URL.
 */
import type { ComponentType } from "react";

export const PROTOTYPE_STATUSES = ["draft", "review", "approved", "archived"] as const;
export type PrototypeStatus = (typeof PROTOTYPE_STATUSES)[number];

export const PROTOTYPE_MODULES = [
  "app-shell",
  "community-hub",
  "forum",
  "newsroom",
  "personal-hub",
  "command-deck",
  "research-lab",
  "other",
] as const;
export type PrototypeModule = (typeof PROTOTYPE_MODULES)[number];

export const PROTOTYPE_SCOPES = ["legacy", "v1", "kanagawa"] as const;
export type PrototypeScope = (typeof PROTOTYPE_SCOPES)[number];

/** Test viewports for the preview frame, not production breakpoints. `width: null` = available width. */
export const PROTOTYPE_VIEWPORTS = {
  mobile: { label: "Mobile", width: 390 },
  tablet: { label: "Tablet", width: 768 },
  laptop: { label: "Laptop", width: 1280 },
  desktop: { label: "Desktop", width: 1440 },
  full: { label: "Full width", width: null },
} as const;
export type PrototypeViewportId = keyof typeof PROTOTYPE_VIEWPORTS;

export type PrototypeScenario = Readonly<{ id: string; label: string; description?: string }>;

export type PrototypeMetadata = Readonly<{
  /** Stable kebab-case id; used in URLs and never reused. */
  id: string;
  title: string;
  description: string;
  module: PrototypeModule;
  /** Semantic version of the design; a significant change of an approved design needs a new version. */
  version: string;
  status: PrototypeStatus;
  /** The first scenario is the initial one. */
  scenarios: readonly [PrototypeScenario, ...PrototypeScenario[]];
  viewports: readonly PrototypeViewportId[];
  /** Repository path of the specification, if one exists. */
  specPath?: string;
  /** Git revision at which the owner approved this version (required for `approved`). */
  approvedRevision?: string;
}>;

export type PrototypeProps = Readonly<{ scenario: string }>;

export type PrototypeEntry = Readonly<{
  metadata: PrototypeMetadata;
  load: () => Promise<{ default: ComponentType<PrototypeProps> }>;
}>;
