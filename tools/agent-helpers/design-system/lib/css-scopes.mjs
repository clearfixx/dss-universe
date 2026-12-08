// Shared helper for the Package C audit tools (read-only): reads design-scope colour tokens
// from apps/web/src/app/globals.css and provides strict colour/contrast maths.
// Never guesses: an unrecognised colour throws instead of becoming NaN or being skipped.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const GLOBALS = "apps/web/src/app/globals.css";

export function readScopes(root = process.cwd()) {
  const css = readFileSync(join(root, GLOBALS), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const collect = (test) => {
    const out = {};
    for (const m of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{([^{}]*)\}/g)) {
      if (!m[2].split(",").some((s) => test(s.trim()))) continue;
      for (const d of m[3].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
    }
    return out;
  };
  // v1 owns the shared baseline block; Kanagawa = baseline + its own block (later wins).
  const scopes = {
    legacy: collect((s) => s === ":root"),
    v1: collect((s) => s === '[data-dss-design="v1"]'),
    kanagawa: collect((s) => s === '[data-dss-design="kanagawa"]'),
  };
  const lookup = (scope, name) => scopes[scope][name] ?? (scope !== "legacy" ? scopes.v1[name] : undefined) ?? scopes.legacy[name];
  const resolve = (scope, name, depth = 0) => {
    const v = lookup(scope, name);
    if (v === undefined) throw new Error(`Token ${name} is not defined for scope ${scope}`);
    const ref = v.match(/^var\((--[a-z0-9-]+)\)$/);
    if (!ref) return v;
    if (depth > 5) throw new Error(`Token ${name} in ${scope}: reference chain too deep`);
    return resolve(scope, ref[1], depth + 1);
  };
  // An optional token may be absent (undefined). A token that exists but has a broken var() chain
  // still throws: a missing optional token and a corrupted chain are different situations.
  const resolveOptional = (scope, name) => (lookup(scope, name) === undefined ? undefined : resolve(scope, name));
  return { scopes, resolve, resolveOptional };
}

/** Parses #rgb/#rrggbb/rgba()/rgb() into {r,g,b,a}; throws on anything else. */
const channel = (n, what, value) => { if (!Number.isFinite(n) || n < 0 || n > 255) throw new Error(`Invalid ${what} channel in "${value}"`); return n; };
const alpha = (n, value) => { if (!Number.isFinite(n) || n < 0 || n > 1) throw new Error(`Alpha outside 0–1 in "${value}"`); return n; };
export function parseColor(value) {
  if (value && typeof value === "object") {
    const { r, g, b, a } = value;
    return { r: channel(r, "red", JSON.stringify(value)), g: channel(g, "green", JSON.stringify(value)), b: channel(b, "blue", JSON.stringify(value)), a: alpha(a, JSON.stringify(value)) };
  }
  const v = String(value).trim();
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
  m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
  m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)$/i);
  if (m) return { r: channel(+m[1], "red", v), g: channel(+m[2], "green", v), b: channel(+m[3], "blue", v), a: m[4] === undefined ? 1 : alpha(+m[4], v) };
  throw new Error(`Unrecognised colour value: "${value}"`);
}

/** Composites `over` (with its alpha, optionally scaled by `opacity`) onto an opaque `under`. */
export function blend(over, under, opacity = 1) {
  const o = parseColor(over), u = parseColor(under);
  if (u.a !== 1) throw new Error(`Underlying colour must be opaque: ${under}`);
  const a = o.a * opacity;
  return { r: o.r * a + u.r * (1 - a), g: o.g * a + u.g * (1 - a), b: o.b * a + u.b * (1 - a), a: 1 };
}

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
/** WCAG contrast of two colours; a translucent foreground is first composited on the background. */
export function contrast(fg, bg) {
  const b = typeof bg === "string" ? parseColor(bg) : bg;
  if (b.a !== 1) throw new Error("Background must be opaque");
  const f = typeof fg === "string" ? parseColor(fg) : fg;
  const fc = f.a === 1 ? f : blend(f, b);
  const [x, y] = [luminance(fc), luminance(b)];
  const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  if (!Number.isFinite(ratio)) throw new Error(`Contrast is not finite for ${JSON.stringify(fg)} on ${JSON.stringify(bg)}`);
  return ratio;
}
export const hex = ({ r, g, b }) => "#" + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

// ---- oklab mixing (what Tailwind's `color-mix(in oklab, …)` hover classes compute) ---------------
const toLin = (c) => lin(c), fromLin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function toOklab({ r, g, b }) {
  const [R, G, B] = [toLin(r), toLin(g), toLin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const [r, g, bl] = c.map((v) => Math.min(255, Math.max(0, fromLin(Math.min(1, Math.max(0, v))))));
  return { r, g: g, b: bl, a: 1 };
}
/** color-mix(in oklab, base, other percent%) with opaque inputs. */
export function mixOklab(base, other, percent) {
  const x = toOklab(parseColor(base)), y = toOklab(parseColor(other)), t = percent / 100;
  return fromOklab(x.map((v, i) => v * (1 - t) + y[i] * t));
}

/** RGBA equality that respects alpha (two colours are the same only if channels and alpha match). */
export function sameColor(a, b, tolerance = 0.5) {
  const x = parseColor(a), y = parseColor(b);
  return Math.abs(x.r - y.r) <= tolerance && Math.abs(x.g - y.g) <= tolerance && Math.abs(x.b - y.b) <= tolerance && Math.abs(x.a - y.a) < 0.005;
}
