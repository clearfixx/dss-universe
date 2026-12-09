import { BUILTIN_PALETTES, KANAGAWA_CURRENT, TOKENS, TOKEN_IDS, referenceOf, type Palette, type PaletteValues } from "./palettes";
import { isHexColor } from "./color-math";

export const STORAGE_KEY = "dss-color-lab:v1";
export const MAX_NAME = 60;
export const MAX_PRESETS = 50;

export type ImportResult = { ok: true; name: string; values: PaletteValues; warnings: string[] } | { ok: false; error: string };

export function isValidValue(value: unknown): value is string {
  return typeof value === "string" && (isHexColor(value) || referenceOf(value) !== null);
}

/** Validates a JSON string `{ name, tokens }`. Unknown tokens are dropped with a warning; missing ones fall back to preset A. */
export function parsePaletteJson(text: string): ImportResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: "Not valid JSON." }; }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, error: "Expected an object with name and tokens." };
  const { name, tokens } = data as { name?: unknown; tokens?: unknown };
  if (typeof tokens !== "object" || tokens === null || Array.isArray(tokens)) return { ok: false, error: "tokens must be an object." };
  const warnings: string[] = [];
  const values: Record<string, string> = { ...KANAGAWA_CURRENT };
  for (const [key, value] of Object.entries(tokens)) {
    const id = key.replace(/^--/, "");
    if (!TOKEN_IDS.has(id)) { warnings.push(`Unknown token "${key}" ignored.`); continue; }
    if (!isValidValue(value)) return { ok: false, error: `Invalid value for "${key}": use #rgb, #rrggbb, #rrggbbaa or var(--token).` };
    if (referenceOf(value) === id) return { ok: false, error: `"${key}" cannot reference itself.` };
    values[id] = value;
  }
  for (const start of Object.keys(values)) {
    const seen = new Set<string>([start]);
    for (let ref = referenceOf(values[start]!); ref; ref = referenceOf(values[ref]!)) {
      if (seen.has(ref)) return { ok: false, error: `Token references form a cycle at "${ref}".` };
      seen.add(ref);
    }
  }
  const cleanName = typeof name === "string" && name.trim() ? name.trim().slice(0, MAX_NAME) : "Imported palette";
  return { ok: true, name: cleanName, values, warnings };
}

export function exportJson(palette: Pick<Palette, "name" | "values">, changedFrom?: PaletteValues): string {
  const tokens: Record<string, string> = {};
  for (const token of TOKENS) {
    const value = palette.values[token.id]!;
    if (!changedFrom || changedFrom[token.id] !== value) tokens[token.id] = value;
  }
  return JSON.stringify({ name: palette.name, tokens }, null, 2);
}

export function exportCss(palette: Pick<Palette, "name" | "values">, changedFrom?: PaletteValues): string {
  const lines = TOKENS.filter((token) => !changedFrom || changedFrom[token.id] !== palette.values[token.id]).map((token) => `  --${token.id}: ${palette.values[token.id]};`);
  return `/* DSS Color Lab: ${palette.name.replace(/\*\//g, "")} */\n[data-dss-design="kanagawa"] {\n${lines.join("\n")}\n}\n`;
}

export function changedIds(values: PaletteValues, base: PaletteValues): string[] {
  return TOKENS.filter((token) => values[token.id] !== base[token.id]).map((token) => token.id);
}

type Stored = { palettes: Palette[]; left: string; right: string };

function sanitize(raw: unknown): Stored | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { palettes, left, right } = raw as { palettes?: unknown; left?: unknown; right?: unknown };
  if (!Array.isArray(palettes)) return null;
  const custom: Palette[] = [];
  for (const entry of palettes.slice(0, MAX_PRESETS)) {
    const item = entry as { id?: unknown; name?: unknown; values?: unknown };
    if (typeof item?.id !== "string" || typeof item.name !== "string" || typeof item.values !== "object" || item.values === null) continue;
    const values: Record<string, string> = { ...KANAGAWA_CURRENT };
    for (const [key, value] of Object.entries(item.values)) if (TOKEN_IDS.has(key) && isValidValue(value)) values[key] = value;
    custom.push({ id: item.id.slice(0, 60), name: item.name.slice(0, MAX_NAME), builtin: false, values });
  }
  const all = [...BUILTIN_PALETTES, ...custom];
  const pick = (id: unknown, fallback: string) => (typeof id === "string" && all.some((p) => p.id === id) ? id : fallback);
  return { palettes: custom, left: pick(left, "kanagawa-current"), right: pick(right, "kanagawa-refined") };
}

export function loadState(storage: Pick<Storage, "getItem"> | undefined): Stored {
  const fallback: Stored = { palettes: [], left: "kanagawa-current", right: "kanagawa-refined" };
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return (text ? sanitize(JSON.parse(text)) : null) ?? fallback;
  } catch { return fallback; }
}

/** True only when the state was actually written; a missing Storage is a failure, not a success. */
export function saveState(storage: Pick<Storage, "setItem"> | undefined, state: Stored): boolean {
  if (!storage) return false;
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}

// Browser bindings. This is the only Studio file that touches web storage (see isolation.spec.ts).
const CHANGE_EVENT = "dss-color-lab:change";

export function browserStorage(): Storage | undefined {
  try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; }
}

export function readStoredText(): string {
  try { return browserStorage()?.getItem(STORAGE_KEY) ?? ""; } catch { return ""; }
}

export function subscribeStored(notify: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, notify);
  window.addEventListener("storage", notify);
  return () => { window.removeEventListener(CHANGE_EVENT, notify); window.removeEventListener("storage", notify); };
}

/** Writes the state and notifies subscribers. Returns false when the browser refused (private mode, quota). */
export function commitStored(state: Stored): boolean {
  const ok = saveState(browserStorage(), state);
  if (ok) window.dispatchEvent(new Event(CHANGE_EVENT));
  return ok;
}

export function parseStored(text: string): Stored {
  return loadState({ getItem: () => (text === "" ? null : text) });
}

export function newPaletteId(): string {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export type { Stored };
