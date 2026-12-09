import { parseHex, type Rgba } from "./color-math";
import { referenceOf, type PaletteValues } from "./palettes";

/** Resolves a token to a concrete colour by following `var(--token)` references (cycle-safe). */
export function resolveToken(values: PaletteValues, id: string): Rgba | null {
  const seen = new Set<string>();
  let value = values[id];
  while (value !== undefined) {
    const reference = referenceOf(value);
    if (reference === null) return parseHex(value);
    if (seen.has(reference)) return null;
    seen.add(reference);
    value = values[reference];
  }
  return null;
}
