import { t } from "@/i18n";
import { parseColor, round } from "./color";
import { type GradientLayer, type GradientType, type RadialSize, HUES, RADIAL_SIZES, SPACES, makeLayer, makeStop, uid } from "./gradient";
import type { Hue, Space } from "./color";

/** Splits on a separator that is not inside parentheses. */
export function splitTopLevel(input: string, separator: "," | " "): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    const isSep = separator === "," ? ch === "," : /\s/.test(ch);
    if (isSep && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** Strips comments, a leading `property:` and a trailing `;` or `!important`. Returns the property name too. */
function unwrap(input: string, pick: RegExp): { property: string; value: string } {
  const clean = input.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  const declarations = clean.split(/;(?![^()]*\))/).map((d) => d.trim()).filter(Boolean);
  // In a block of prefixed fallbacks the standard declaration wins, and the last one as in CSS.
  const hits = declarations.filter((d) => pick.test(d));
  const standard = hits.filter((d) => !/(^|[\s:,(])-(webkit|moz|o|ms)-|progid:/i.test(d));
  const chosen = standard[standard.length - 1] ?? hits[hits.length - 1] ?? declarations[0] ?? "";
  const body = chosen.replace(/^[^{]*\{/, "").replace(/\}\s*$/, "").trim();
  const match = /^(-{0,2}[a-z][a-z0-9-]*)\s*:\s*([\s\S]+)$/i.exec(body);
  const value = (match ? match[2] : body).replace(/!important\s*$/i, "").trim();
  return { property: match ? match[1].toLowerCase() : "", value };
}

const ANGLE = /^(-?[\d.]+)(deg|turn|rad|grad)$/i;

function toDegrees(token: string): number | null {
  const m = ANGLE.exec(token);
  if (!m) return token === "0" ? 0 : null;
  const v = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  return unit === "deg" ? v : unit === "turn" ? v * 360 : unit === "rad" ? (v * 180) / Math.PI : v * 0.9;
}

const SIDE_ANGLES: Record<string, number> = {
  top: 0, "top right": 45, "right top": 45, right: 90, "bottom right": 135, "right bottom": 135, bottom: 180,
  "bottom left": 225, "left bottom": 225, left: 270, "top left": 315, "left top": 315,
};

function parsePosition(text: string): { x: number; y: number } | null {
  const tokens = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > 2) return null;
  let x: number | null = null;
  let y: number | null = null;
  const rest: number[] = [];
  for (const t of tokens) {
    if (t === "left") x = 0;
    else if (t === "right") x = 100;
    else if (t === "top") y = 0;
    else if (t === "bottom") y = 100;
    else if (t === "center") rest.push(50);
    else if (/^-?[\d.]+%$/.test(t) || (/^-?[\d.]+(px|em|rem)?$/.test(t) && parseFloat(t) === 0)) rest.push(parseFloat(t));
    else return null;
  }
  for (const v of rest) {
    if (x === null) x = v;
    else if (y === null) y = v;
  }
  return { x: x ?? 50, y: y ?? 50 };
}

export type ParsedGradient = { layers: GradientLayer[]; warnings: string[] };

type RawStop = { color: string; alpha: number; pos: number | null; unit: "%" | "px" };

function parseLayer(type: GradientType, repeating: boolean, body: string, warnings: string[]): GradientLayer | null {
  const args = splitTopLevel(body, ",");
  if (args.length === 0) return null;
  const layer = makeLayer({ type, repeating, angle: type === "linear" ? 180 : 0, stops: [] });

  // The first argument is configuration unless it starts with a colour.
  const first = args[0].toLowerCase();
  const isConfig =
    /^(to|in|from|at|circle|ellipse|closest-side|closest-corner|farthest-side|farthest-corner)\b/.test(first) ||
    ANGLE.test(first.split(/\s+/)[0]) ||
    (type === "linear" && first.split(/\s+/)[0] === "0") ||
    (type !== "linear" && /^-?[\d.]+(px|%|em|rem)(?=\s|$)/.test(first));
  if (isConfig) {
    args.shift();
    let config = first;
    const method = /\bin\s+([a-z0-9-]+)(?:\s+(shorter|longer|increasing|decreasing)\s+hue)?/.exec(config);
    if (method) {
      config = config.replace(method[0], " ");
      if ((SPACES as string[]).includes(method[1])) layer.space = method[1] as Space;
      else warnings.push(t("Interpolation space \"{space}\" is not editable here, so sRGB is used.", { space: method[1] }));
      if (method[2] && (HUES as string[]).includes(method[2]) && layer.space === "oklch") layer.hue = method[2] as Hue;
    }
    const at = /\bat\s+(.+)$/.exec(config);
    if (at) {
      config = config.replace(at[0], " ");
      const pos = parsePosition(at[1]);
      if (pos) Object.assign(layer, pos);
      else warnings.push(t("Position \"{position}\" uses lengths, so the centre was reset to 50% 50%.", { position: at[1].trim() }));
    }
    config = config.trim();
    if (type === "linear") {
      if (config.startsWith("to ")) {
        const side = config.slice(3).trim().replace(/\s+/g, " ");
        if (side in SIDE_ANGLES) {
          layer.angle = SIDE_ANGLES[side];
          if (side.includes(" ")) warnings.push(t("\"to {side}\" depends on the element's shape. It was converted to {angle}deg.", { side, angle: layer.angle }));
        }
      } else if (config) {
        const deg = toDegrees(config.split(/\s+/)[0]);
        if (deg !== null) layer.angle = ((deg % 360) + 360) % 360;
      }
    } else if (type === "conic") {
      const from = /from\s+(\S+)/.exec(config);
      const deg = from ? toDegrees(from[1]) : null;
      if (deg !== null) layer.angle = ((deg % 360) + 360) % 360;
    } else {
      const words = config.split(/\s+/).filter(Boolean);
      const explicit = words.filter((w) => /^-?[\d.]+(px|%|em|rem)?$/.test(w));
      if (words.includes("circle")) layer.shape = "circle";
      else if (words.includes("ellipse")) layer.shape = "ellipse";
      else if (explicit.length === 1) layer.shape = "circle";
      const size = words.find((w) => (RADIAL_SIZES as string[]).includes(w));
      if (size) layer.size = size as RadialSize;
      if (explicit.length) warnings.push(t("An explicit radial size was replaced with farthest-corner."));
    }
  }

  const raw: RawStop[] = [];
  for (const arg of args) {
    const tokens = splitTopLevel(arg, " ");
    const positions: { value: number; unit: "%" | "px" }[] = [];
    while (tokens.length > 0 && positions.length < 2) {
      const last = tokens[tokens.length - 1].toLowerCase();
      let parsed: { value: number; unit: "%" | "px" } | null = null;
      const length = /^(-?[\d.]+)(%|px|em|rem)?$/.exec(last);
      if (length && (length[2] || parseFloat(length[1]) === 0)) {
        const v = parseFloat(length[1]);
        parsed = length[2] === "px" ? { value: v, unit: "px" } : length[2] === "em" || length[2] === "rem" ? { value: v * 16, unit: "px" } : { value: v, unit: "%" };
      } else if (type === "conic") {
        const deg = toDegrees(last);
        if (deg !== null) parsed = { value: deg / 3.6, unit: "%" };
      }
      if (!parsed) break;
      positions.unshift(parsed);
      tokens.pop();
    }
    if (tokens.length === 0) {
      if (positions.length) warnings.push(t("Colour hints (a position on its own between two stops) are not supported and were skipped."));
      continue;
    }
    const color = parseColor(tokens.join(" "));
    if (!color) {
      warnings.push(t("Could not read the colour \"{color}\".", { color: tokens.join(" ") }));
      continue;
    }
    if (positions.length === 0) raw.push({ color: color.hex, alpha: color.alpha, pos: null, unit: "%" });
    for (const p of positions) raw.push({ color: color.hex, alpha: color.alpha, pos: p.value, unit: p.unit });
  }
  if (raw.length === 0) return null;
  if (raw.length === 1) raw.push({ ...raw[0] });

  const usesPx = type !== "conic" && raw.some((s) => s.unit === "px" && s.pos !== null && s.pos !== 0);
  if (usesPx && raw.some((s) => s.unit === "%" && s.pos !== null && s.pos !== 0)) {
    warnings.push(t("Stops mix pixels and percentages. Percentages were read as pixels."));
  }
  // CSS fix-up: missing first and last positions, positions that go backwards, then even spacing.
  const definedMax = Math.max(0, ...raw.map((s) => s.pos ?? 0));
  if (raw[0].pos === null) raw[0].pos = 0;
  if (raw[raw.length - 1].pos === null) {
    if (usesPx) warnings.push(t("The last stop has no position. It was placed at {distance}px, not at 100%.", { distance: Math.max(definedMax, 100) }));
    raw[raw.length - 1].pos = usesPx ? Math.max(definedMax, 100) : 100;
  }
  let floor = raw[0].pos;
  for (const s of raw) {
    if (s.pos === null) continue;
    if (s.pos < floor) s.pos = floor;
    floor = s.pos;
  }
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].pos !== null) continue;
    let j = i;
    while (raw[j].pos === null) j++;
    const from = raw[i - 1].pos as number;
    const to = raw[j].pos as number;
    for (let k = i; k < j; k++) raw[k].pos = from + ((to - from) * (k - i + 1)) / (j - i + 1);
  }

  if (raw.some((s) => (s.pos as number) < 0)) warnings.push(t("Stop positions below 0 are not supported and were moved to 0."));
  const max = Math.max(...raw.map((s) => s.pos as number));
  layer.unit = usesPx ? "px" : "%";
  layer.scale = (usesPx || repeating || max > 100) && max > 0 ? round(max) : 100;
  layer.stops = raw.map((s) => makeStop(s.color, round(Math.min(100, Math.max(0, ((s.pos as number) / layer.scale) * 100)), 4), s.alpha));
  return layer;
}

/** Reads a `background` / `background-image` value made of one or more CSS gradients. */
export function parseGradient(input: string): ParsedGradient | null {
  const { value } = unwrap(input, /gradient\(/i);
  const warnings: string[] = [];
  const layers: GradientLayer[] = [];
  for (const part of splitTopLevel(value, ",")) {
    // Find the gradient function and its matching bracket, so the rest of a `background` shorthand
    // (no-repeat, fixed, center / cover, a colour) does not hide it.
    const open = /(repeating-)?(linear|radial|conic)-gradient\(/i.exec(part);
    if (!open) {
      if (part) warnings.push(t("\"{part}\" is not a gradient and was skipped.", { part: part.length > 40 ? `${part.slice(0, 40)}…` : part }));
      continue;
    }
    const start = open.index + open[0].length;
    let end = start;
    let depth = 1;
    while (end < part.length && depth > 0) {
      const ch = part[end++];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
    }
    const layer = parseLayer(open[2].toLowerCase() as GradientType, Boolean(open[1]), part.slice(start, depth === 0 ? end - 1 : end), warnings);
    if (layer) layers.push(layer);
  }
  return layers.length ? { layers, warnings } : null;
}

export type ParsedShadow = { x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean; id: string };
export type ParsedShadows = { kind: "box" | "text"; shadows: ParsedShadow[]; warnings: string[] };

/** Reads a `box-shadow` or `text-shadow` value. */
export function parseShadows(input: string): ParsedShadows | null {
  const { property, value } = unwrap(input, /shadow\s*:/i);
  if (!value || /gradient\(/i.test(value)) return null;
  const warnings: string[] = [];
  const shadows: ParsedShadow[] = [];
  for (const part of splitTopLevel(value, ",")) {
    const lengths: number[] = [];
    const rest: string[] = [];
    let inset = false;
    for (const token of splitTopLevel(part, " ")) {
      const m = /^(-?[\d.]+)(px|em|rem)?$/i.exec(token);
      if (token.toLowerCase() === "inset") inset = true;
      else if (m && (m[2] || parseFloat(m[1]) === 0 || rest.length === 0)) lengths.push(parseFloat(m[1]) * (m[2] && m[2].toLowerCase() !== "px" ? 16 : 1));
      else rest.push(token);
    }
    if (lengths.length < 2 || lengths.length > 4) {
      if (part.toLowerCase() !== "none") warnings.push(t("Could not read the shadow \"{part}\".", { part }));
      continue;
    }
    const color = rest.length ? parseColor(rest.join(" ")) : { hex: "#000000", alpha: 1 };
    if (!color) {
      warnings.push(t("Could not read the colour \"{color}\".", { color: rest.join(" ") }));
      continue;
    }
    shadows.push({ id: uid(), x: lengths[0], y: lengths[1], blur: Math.max(0, lengths[2] ?? 0), spread: lengths[3] ?? 0, color: color.hex, alpha: color.alpha, inset });
  }
  if (shadows.length === 0) return null;
  const kind = property === "text-shadow" ? "text" : "box";
  return { kind, shadows, warnings };
}
