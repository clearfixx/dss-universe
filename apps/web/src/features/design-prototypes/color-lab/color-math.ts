/** WCAG 2.2 colour maths. Pure functions; no DOM. */

export type Rgba = Readonly<{ r: number; g: number; b: number; a: number }>;

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

export function parseHex(value: string): Rgba | null {
  if (!isHexColor(value)) return null;
  let digits = value.slice(1);
  if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join("");
  const channel = (index: number) => Number.parseInt(digits.slice(index, index + 2), 16);
  return { r: channel(0), g: channel(2), b: channel(4), a: digits.length === 8 ? channel(6) / 255 : 1 };
}

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

export function toHex({ r, g, b, a }: Rgba): string {
  const part = (value: number) => byte(value).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}${a < 1 ? part(a * 255) : ""}`;
}

/** Parses `rgb()/rgba()` as returned by getComputedStyle. */
export function parseCssRgb(value: string): Rgba | null {
  const match = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value.trim());
  if (!match) return null;
  const alpha = match[4] === undefined ? 1 : match[4].endsWith("%") ? Number.parseFloat(match[4]) / 100 : Number.parseFloat(match[4]);
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha };
}

/** Source-over compositing of a (possibly translucent) colour onto an opaque background. */
export function composite(foreground: Rgba, background: Rgba): Rgba {
  const a = foreground.a;
  return { r: foreground.r * a + background.r * (1 - a), g: foreground.g * a + background.g * (1 - a), b: foreground.b * a + background.b * (1 - a), a: 1 };
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function luminance({ r, g, b }: Rgba): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Contrast ratio; a translucent foreground is composited on the background first, a translucent background on `canvas`. */
export function contrastRatio(foreground: Rgba, background: Rgba, canvas: Rgba = { r: 0, g: 0, b: 0, a: 1 }): number {
  const bg = background.a < 1 ? composite(background, canvas) : background;
  const fg = foreground.a < 1 ? composite(foreground, bg) : foreground;
  const [light, dark] = [luminance(fg), luminance(bg)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export type Grade = Readonly<{ ratio: number; aa: boolean; aaa: boolean; aaLarge: boolean; aaaLarge: boolean; nonText: boolean }>;

export function grade(ratio: number): Grade {
  // Compare on the rounded-down value so 4.499 never reads as 4.5.
  const value = Math.floor(ratio * 100) / 100;
  return { ratio: value, aa: value >= 4.5, aaa: value >= 7, aaLarge: value >= 3, aaaLarge: value >= 4.5, nonText: value >= 3 };
}
