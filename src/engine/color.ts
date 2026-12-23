/** Colour maths: parsing, formatting, OKLab/OKLCH conversion, CSS-style interpolation and contrast. */

export type Space = "srgb" | "oklab" | "oklch";
export type Hue = "shorter" | "longer" | "increasing" | "decreasing";
/** Coordinates in an interpolation space plus alpha. A missing hue is NaN. */
export type Vec4 = [number, number, number, number];
export type ColorValue = { hex: string; alpha: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const round = (v: number, places = 2) => {
  const f = 10 ** places;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** `#rrggbb` when opaque, `#rrggbb00` when it cannot be seen, otherwise `rgba(r, g, b, a)`. */
export function formatColor(hex: string, alpha = 1): string {
  if (alpha >= 0.999) return hex.toLowerCase();
  if (alpha <= 0.0005) return `${hex.toLowerCase()}00`;
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${round(clamp(alpha, 0, 1), 3)})`;
}

const NAMED: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00",
  orange: "#ffa500", purple: "#800080", pink: "#ffc0cb", cyan: "#00ffff", aqua: "#00ffff", magenta: "#ff00ff",
  fuchsia: "#ff00ff", gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", teal: "#008080",
  lime: "#00ff00", maroon: "#800000", olive: "#808000", gold: "#ffd700", indigo: "#4b0082", violet: "#ee82ee",
  coral: "#ff7f50", salmon: "#fa8072", tomato: "#ff6347", crimson: "#dc143c", hotpink: "#ff69b4",
  skyblue: "#87ceeb", turquoise: "#40e0d0", orchid: "#da70d6", plum: "#dda0dd", khaki: "#f0e68c",
  beige: "#f5f5dc", ivory: "#fffff0", lavender: "#e6e6fa", rebeccapurple: "#663399",
};

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function parseAlpha(token: string | undefined): number {
  if (token === undefined) return 1;
  const v = parseFloat(token);
  if (!Number.isFinite(v)) return 1;
  return clamp(token.endsWith("%") ? v / 100 : v, 0, 1);
}

/** Parses hex, rgb(), hsl(), `transparent` and common named colours without touching the DOM. */
function parsePure(input: string): ColorValue | null {
  const s = input.trim().toLowerCase();
  if (s === "transparent") return { hex: "#000000", alpha: 0 };
  if (NAMED[s]) return { hex: NAMED[s], alpha: 1 };
  if (/^#[0-9a-f]+$/.test(s)) {
    const h = s.slice(1);
    if (h.length === 3 || h.length === 4) {
      const [r, g, b, a] = h.split("").map((c) => c + c);
      return { hex: `#${r}${g}${b}`, alpha: a ? parseInt(a, 16) / 255 : 1 };
    }
    if (h.length === 6) return { hex: s, alpha: 1 };
    if (h.length === 8) return { hex: s.slice(0, 7), alpha: parseInt(h.slice(6), 16) / 255 };
    return null;
  }
  const fn = /^(rgba?|hsla?)\(([^()]*)\)$/.exec(s);
  if (!fn) return null;
  const parts = fn[2].replace(/\//g, " ").split(/[\s,]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;
  if (parts.slice(0, 3).some((p) => !/^-?[\d.]+(e-?\d+)?(%|deg|turn|rad|grad)?$/.test(p) && p !== "none")) return null;
  const num = (p: string) => (p === "none" ? 0 : parseFloat(p));
  const alpha = parseAlpha(parts[3]);
  if (fn[1].startsWith("rgb")) {
    const ch = (p: string) => (p.endsWith("%") ? (num(p) / 100) * 255 : num(p));
    return { hex: rgbToHex(ch(parts[0]), ch(parts[1]), ch(parts[2])), alpha };
  }
  let h = num(parts[0]);
  if (parts[0].endsWith("turn")) h *= 360;
  else if (parts[0].endsWith("grad")) h *= 0.9;
  else if (parts[0].endsWith("rad")) h = (h * 180) / Math.PI;
  const [r, g, b] = hslToRgb(h, clamp(num(parts[1]) / 100, 0, 1), clamp(num(parts[2]) / 100, 0, 1));
  return { hex: rgbToHex(r, g, b), alpha };
}

let scratch: CanvasRenderingContext2D | null | undefined;

/** Lets the browser resolve anything it understands (oklch(), color-mix(), every named colour). */
function parseWithCanvas(input: string): ColorValue | null {
  if (typeof document === "undefined") return null;
  if (scratch === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    scratch = canvas.getContext("2d", { willReadFrequently: true });
  }
  const ctx = scratch;
  if (!ctx) return null;
  ctx.fillStyle = "#000000";
  ctx.fillStyle = input;
  const first = ctx.fillStyle;
  ctx.fillStyle = "#ffffff";
  ctx.fillStyle = input;
  if (first !== ctx.fillStyle || typeof first !== "string") return null;
  const direct = parsePure(first);
  if (direct) return direct;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { hex: rgbToHex(r, g, b), alpha: round(a / 255, 3) };
}

export function parseColor(input: string): ColorValue | null {
  if (!input || /var\(|currentcolor/i.test(input)) return null;
  return parsePure(input) ?? parseWithCanvas(input.trim());
}

// --- sRGB <-> OKLab ------------------------------------------------------------------------

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToRgb(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const out = (v: number) => clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255;
  return [out(lr), out(lg), out(lb)];
}

export function oklchToHex(L: number, C: number, H: number): string {
  const h = (H * Math.PI) / 180;
  const [r, g, b] = oklabToRgb(L, C * Math.cos(h), C * Math.sin(h));
  return rgbToHex(r, g, b);
}

// --- Interpolation, following CSS Color 4 (premultiplied alpha, hue fix-up) ------------------

export function toSpace(hex: string, alpha: number, space: Space): Vec4 {
  const [r, g, b] = hexToRgb(hex);
  if (space === "srgb") return [r, g, b, alpha];
  const [L, a, bb] = rgbToOklab(r, g, b);
  if (space === "oklab") return [L, a, bb, alpha];
  const C = Math.hypot(a, bb);
  const H = C < 1e-4 ? NaN : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return [L, C, H, alpha];
}

/** Returns [r, g, b, a] with r, g, b in 0-255 and a in 0-1. */
export function fromSpace(v: Vec4, space: Space): Vec4 {
  if (space === "srgb") return [clamp(v[0], 0, 255), clamp(v[1], 0, 255), clamp(v[2], 0, 255), v[3]];
  if (space === "oklab") return [...oklabToRgb(v[0], v[1], v[2]), v[3]];
  const h = ((Number.isNaN(v[2]) ? 0 : v[2]) * Math.PI) / 180;
  return [...oklabToRgb(v[0], v[1] * Math.cos(h), v[1] * Math.sin(h)), v[3]];
}

export function mixSpace(a: Vec4, b: Vec4, t: number, space: Space, hue: Hue = "shorter"): Vec4 {
  const alpha = a[3] + (b[3] - a[3]) * t;
  const pre = (i: number) => {
    const v = a[i] * a[3] + (b[i] * b[3] - a[i] * a[3]) * t;
    return alpha > 1e-6 ? v / alpha : a[i] + (b[i] - a[i]) * t;
  };
  if (space !== "oklch") return [pre(0), pre(1), pre(2), alpha];
  let h1 = a[2];
  let h2 = b[2];
  if (Number.isNaN(h1) && Number.isNaN(h2)) h1 = h2 = 0;
  else if (Number.isNaN(h1)) h1 = h2;
  else if (Number.isNaN(h2)) h2 = h1;
  const d = h2 - h1;
  if (hue === "shorter") {
    if (d > 180) h1 += 360;
    else if (d < -180) h2 += 360;
  } else if (hue === "longer") {
    if (d > 0 && d < 180) h1 += 360;
    else if (d > -180 && d <= 0) h2 += 360;
  } else if (hue === "increasing") {
    if (d < 0) h2 += 360;
  } else if (d > 0) h1 += 360;
  return [pre(0), pre(1), h1 + (h2 - h1) * t, alpha];
}

/** Mixes two colours and returns the result as hex plus alpha. */
export function mixColors(a: ColorValue, b: ColorValue, t: number, space: Space, hue: Hue = "shorter"): ColorValue {
  const [r, g, bl, al] = fromSpace(mixSpace(toSpace(a.hex, a.alpha, space), toSpace(b.hex, b.alpha, space), t, space, hue), space);
  return { hex: rgbToHex(r, g, bl), alpha: round(al, 3) };
}

/** A colour as `oklab()`. Browsers move from and to such a colour through OKLab, not through grey. */
export function formatOklab(hex: string, alpha = 1): string {
  const [L, a, b] = rgbToOklab(...hexToRgb(hex));
  return `oklab(${round(L * 100, 2)}% ${round(a, 4)} ${round(b, 4)}${alpha >= 0.999 ? "" : ` / ${round(clamp(alpha, 0, 1), 3)}`})`;
}

/** How colourful a colour is, whatever its hue and lightness. A grey has 0, the strongest colours of a screen about 0.3. */
export function chroma(hex: string): number {
  const [, a, b] = rgbToOklab(...hexToRgb(hex));
  return Math.hypot(a, b);
}

// --- Contrast -----------------------------------------------------------------------------

/** The light of a channel in steps of a sixteenth. What lies between two steps runs in a straight line. */
const LINEAR = Float64Array.from({ length: 255 * 16 + 2 }, (_, i) => toLinear(i / 16 / 255));
const linear = (c: number): number => {
  const at = Math.floor(c * 16);
  return LINEAR[at] + (LINEAR[at + 1] - LINEAR[at]) * (c * 16 - at);
};

/** How much light a colour gives, 0 to 1. Red, green and blue run from 0 to 255. */
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(l1: number, l2: number): number {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
