/**
 * DSS Design Studio: the prototype registry. Register a prototype by adding
 * one entry here; `load` must be a literal dynamic import so the prototype is
 * code-split and only fetched by the preview route.
 */
import {
  PROTOTYPE_MODULES,
  PROTOTYPE_SCOPES,
  PROTOTYPE_STATUSES,
  PROTOTYPE_VIEWPORTS,
  type PrototypeEntry,
  type PrototypeMetadata,
  type PrototypeScope,
  type PrototypeViewportId,
} from "./types";
import { colorLabMetadata } from "./color-lab/metadata";
import { communityHubHeroMetadata } from "./community-hub-hero/metadata";
import { workspaceSmokeMetadata } from "./workspace-smoke/metadata";
import { localizationCenterMetadata } from "./localization-center/metadata";

export const PROTOTYPE_REGISTRY: readonly PrototypeEntry[] = [
  { metadata: workspaceSmokeMetadata, load: () => import("./workspace-smoke/prototype") },
  { metadata: communityHubHeroMetadata, load: () => import("./community-hub-hero/prototype") },
  { metadata: colorLabMetadata, load: () => import("./color-lab/prototype") },
  { metadata: localizationCenterMetadata, load: () => import("./localization-center/prototype") },
];

const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** Returns human-readable problems; an empty list means the registry is valid. */
export function validateRegistry(entries: readonly PrototypeEntry[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const { metadata: m, load } of entries) {
    const at = `prototype "${m.id}"`;
    if (!ID_PATTERN.test(m.id)) problems.push(`${at}: id must be kebab-case`);
    if (seen.has(m.id)) problems.push(`${at}: duplicate id`);
    seen.add(m.id);
    if (!m.title.trim()) problems.push(`${at}: title is empty`);
    if (!m.description.trim()) problems.push(`${at}: description is empty`);
    if (!VERSION_PATTERN.test(m.version)) problems.push(`${at}: version must be x.y.z`);
    if (!(PROTOTYPE_MODULES as readonly string[]).includes(m.module)) problems.push(`${at}: unknown module`);
    if (!(PROTOTYPE_STATUSES as readonly string[]).includes(m.status)) problems.push(`${at}: unknown status`);
    if (m.status === "approved" && !m.approvedRevision) problems.push(`${at}: approved needs approvedRevision`);
    if (m.status !== "approved" && m.approvedRevision) problems.push(`${at}: only approved prototypes carry approvedRevision`);
    if (m.scenarios.length === 0) problems.push(`${at}: needs at least one scenario`);
    const scenarioIds = new Set<string>();
    for (const s of m.scenarios) {
      if (!ID_PATTERN.test(s.id)) problems.push(`${at}: scenario id "${s.id}" must be kebab-case`);
      if (scenarioIds.has(s.id)) problems.push(`${at}: duplicate scenario "${s.id}"`);
      scenarioIds.add(s.id);
    }
    if (m.viewports.length === 0) problems.push(`${at}: needs at least one viewport`);
    for (const v of m.viewports) if (!(v in PROTOTYPE_VIEWPORTS)) problems.push(`${at}: unknown viewport "${v}"`);
    if (typeof load !== "function") problems.push(`${at}: load must be a function`);
  }
  return problems;
}

/** Lookup by exact id in the registry; nothing is derived from the URL except the key. */
export function getPrototype(id: string, entries: readonly PrototypeEntry[] = PROTOTYPE_REGISTRY): PrototypeEntry | undefined {
  return entries.find((entry) => entry.metadata.id === id);
}

export function parseScope(value: unknown): PrototypeScope {
  return (PROTOTYPE_SCOPES as readonly unknown[]).includes(value) ? (value as PrototypeScope) : "legacy";
}

export function parseViewport(metadata: PrototypeMetadata, value: unknown): PrototypeViewportId {
  const supported = metadata.viewports.find((id) => id === value);
  // Default: the available width when the prototype supports it, otherwise its first viewport.
  return supported ?? (metadata.viewports.includes("full") ? "full" : metadata.viewports[0]!);
}

/** Unknown scenarios fall back to the first (initial) one. */
export function resolveScenario(metadata: PrototypeMetadata, value: unknown): string {
  return metadata.scenarios.find((scenario) => scenario.id === value)?.id ?? metadata.scenarios[0].id;
}

export type PreviewSelection = Readonly<{ entry: PrototypeEntry; scope: PrototypeScope; scenario: string }>;

/** Validated selection for the preview route; `undefined` for an unknown prototype id. */
export function resolvePreview(
  id: string,
  params: Readonly<{ scope?: unknown; scenario?: unknown }>,
  entries: readonly PrototypeEntry[] = PROTOTYPE_REGISTRY,
): PreviewSelection | undefined {
  const entry = getPrototype(id, entries);
  if (!entry) return undefined;
  return { entry, scope: parseScope(params.scope), scenario: resolveScenario(entry.metadata, params.scenario) };
}

export function previewHref(id: string, scope: PrototypeScope, scenario: string): string {
  const query = new URLSearchParams({ scope, scenario });
  return `/command-deck/design/prototypes/${encodeURIComponent(id)}/preview?${query.toString()}`;
}
