import { t } from "@/i18n";
import { parseColor, round } from "./color";
import { type FlatStop, type GradientLayer, type GradientType, HUES, MAX_LAYERS, MAX_STOPS, RADIAL_SIZES, type RadialSize, SPACES, colorAt, makeLayer, makeStop, uid } from "./gradient";
import { thinned } from "./stops";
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

/** Puts the fallback in the place of a variable, because the page that knows its value is somewhere else. */
function withoutVariables(value: string, warnings: string[]): string {
  let rest = value;
  for (let from = 0; ; ) {
    const at = rest.toLowerCase().indexOf("var(", from);
    if (at < 0) return rest;
    let end = at + 4;
    for (let depth = 1; end < rest.length && depth > 0; end++) depth += rest[end] === "(" ? 1 : rest[end] === ")" ? -1 : 0;
    const [name, ...fallback] = splitTopLevel(rest.slice(at + 4, end - 1), ",");
    if (!fallback.length) {
      from = end;
      continue;
    }
    warnings.push(t("“{name}” is not known here, so its fallback was used.", { name }));
    rest = rest.slice(0, at) + fallback.join(", ") + rest.slice(end);
    from = at;
  }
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

const ANGLE = /^([+-]?[\d.]+)(deg|turn|rad|grad)$/i;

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
const around = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** Turns a layer to a side. A corner depends on the shape of the element, and the lab only knows angles. */
function turnTo(layer: GradientLayer, side: string, warnings: string[]): void {
  layer.angle = SIDE_ANGLES[side];
  if (side.includes(" ")) warnings.push(t("\"to {side}\" depends on the element's shape. It was converted to {angle}deg.", { side, angle: layer.angle }));
}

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

/**
 * The first arguments of a prefixed gradient. That older syntax names the side where the light starts, counts its
 * angles from the right and the other way round, and puts the centre before the shape.
 */
function readPrefixed(layer: GradientLayer, args: string[], warnings: string[]): void {
  const first = args[0].toLowerCase().replace(/\s+/g, " ");
  if (layer.type === "linear") {
    const degrees = toDegrees(first);
    if (first in SIDE_ANGLES) {
      const opposite = around(SIDE_ANGLES[first] + 180);
      turnTo(layer, Object.keys(SIDE_ANGLES).find((side) => SIDE_ANGLES[side] === opposite) ?? "bottom", warnings);
    } else if (degrees !== null) layer.angle = around(90 - degrees);
    else return;
    args.shift();
    return;
  }
  const centre = parsePosition(first);
  if (centre) {
    Object.assign(layer, centre);
    args.shift();
  }
  const words = (args[0] ?? "").toLowerCase().split(/\s+/);
  if (!words.every((word) => /^(circle|ellipse|contain|cover)$/.test(word) || (RADIAL_SIZES as string[]).includes(word))) return;
  layer.shape = words.includes("circle") ? "circle" : "ellipse";
  layer.size = words.includes("contain") ? "closest-side" : (words.find((word) => (RADIAL_SIZES as string[]).includes(word)) as RadialSize | undefined) ?? "farthest-corner";
  args.shift();
}

/** Said when a number lies outside what can be set in the lab. */
export const BEYOND = "Some values go further than the lab can. The nearest possible ones were used.";
/** The ruler of the lab ends somewhere, and nothing of a cone shows beyond a whole turn. */
const furthest = (layer: GradientLayer): number => (layer.type === "conic" ? 100 : 2000);
/** A part of a movement the long way round the colour wheel may be the short way, so it cannot be cut. */
const cuttable = (layer: GradientLayer): boolean => layer.space !== "oklch" || layer.hue !== "longer";

/** The colour between stops that may stand anywhere, also below 0. */
function colourOf(layer: GradientLayer, stops: readonly FlatStop[], pos: number): { color: string; alpha: number } {
  const begin = stops[0].pos;
  const span = stops[stops.length - 1].pos - begin || 1;
  return colorAt({ ...layer, stops: stops.map((stop) => makeStop(stop.color, ((stop.pos - begin) / span) * 100, stop.alpha)) }, ((pos - begin) / span) * 100);
}

/** The same picture up to there, ending in the colour it has there. */
function upTo(layer: GradientLayer, stops: FlatStop[], end: number): FlatStop[] {
  if (stops[stops.length - 1].pos <= end) return stops;
  const inside = stops.filter((stop) => stop.pos < end);
  if (!inside.length) return [{ ...stops[0], pos: 0 }, { ...stops[0], pos: end }];
  return [...inside, { ...(stops.find((stop) => stop.pos === end) ?? colourOf(layer, stops, end)), pos: end }];
}

/** A gradient may begin before the element does. The lab begins at 0, so what shows from there on is worked out. */
function fromZero(layer: GradientLayer, stops: FlatStop[]): FlatStop[] {
  const [first, tail] = [stops[0].pos, stops[stops.length - 1]];
  const span = tail.pos - first;
  if (first >= 0) return stops;
  if (!span || (!layer.repeating && tail.pos <= 0)) return [{ ...tail, pos: 0 }, { ...tail, pos: 100 }];
  // A pattern looks the same one tile further on.
  const further = layer.repeating ? Math.floor(-first / span) * span : 0;
  const moved = stops.map((stop) => ({ ...stop, pos: stop.pos + further }));
  const begin = first + further;
  if (begin === 0) return moved;
  const here = moved.filter((stop) => stop.pos === 0);
  const between = colourOf(layer, moved, 0);
  const after = [{ ...(here[here.length - 1] ?? between), pos: 0 }, ...moved.filter((stop) => stop.pos > 0)];
  if (!layer.repeating) return after;
  return [...after, ...moved.filter((stop) => stop.pos < 0).map((stop) => ({ ...stop, pos: stop.pos + span })), { ...(here[0] ?? between), pos: span }];
}

function parseLayer(type: GradientType, repeating: boolean, body: string, warnings: string[], prefixed = false): GradientLayer | null {
  const args = splitTopLevel(body, ",");
  if (args.length === 0) return null;
  const layer = makeLayer({ type, repeating, angle: type === "linear" ? 180 : 0, stops: [] });
  if (prefixed) readPrefixed(layer, args, warnings);
  if (args.length === 0) return null;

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
        if (side in SIDE_ANGLES) turnTo(layer, side, warnings);
      } else if (config) {
        const deg = toDegrees(config.split(/\s+/)[0]);
        if (deg !== null) layer.angle = around(deg);
      }
    } else if (type === "conic") {
      const from = /from\s+(\S+)/.exec(config);
      const deg = from ? toDegrees(from[1]) : null;
      if (deg !== null) layer.angle = around(deg);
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

  let stops: FlatStop[] = raw.map(({ color, alpha, pos }) => ({ color, alpha, pos: pos ?? 0 }));
  if (cuttable(layer)) {
    if (type !== "conic" && stops[stops.length - 1].pos > furthest(layer)) warnings.push(t(BEYOND));
    stops = upTo(layer, fromZero(layer, stops), furthest(layer));
  } else if (stops[0].pos < 0) warnings.push(t("Stop positions below 0 are not supported and were moved to 0."));
  const max = Math.max(...stops.map((s) => s.pos));
  if (stops.length > MAX_STOPS) warnings.push(t("This gradient has {count} stops. The {most} that matter most were kept.", { count: stops.length, most: MAX_STOPS }));
  layer.unit = usesPx ? "px" : "%";
  layer.scale = (usesPx || repeating || max > 100) && max > 0 ? round(max) : 100;
  layer.stops = thinned(stops, MAX_STOPS).map((s) => makeStop(s.color, round(Math.min(100, Math.max(0, (s.pos / layer.scale) * 100)), 4), s.alpha));
  return layer;
}

/** Reads a `background` / `background-image` value made of one or more CSS gradients. */
export function parseGradient(input: string): ParsedGradient | null {
  const warnings: string[] = [];
  const value = withoutVariables(unwrap(input, /gradient\(/i).value, warnings);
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
    const prefixed = /-(webkit|moz|o|ms)-$/i.test(part.slice(0, open.index));
    const layer = parseLayer(open[2].toLowerCase() as GradientType, Boolean(open[1]), part.slice(start, depth === 0 ? end - 1 : end), warnings, prefixed);
    if (layer) layers.push(layer);
  }
  if (layers.length > MAX_LAYERS) warnings.push(t("Only the first {count} layers were taken. More do not fit.", { count: MAX_LAYERS }));
  return layers.length ? { layers: layers.slice(0, MAX_LAYERS), warnings } : null;
}

export type ParsedShadow = { x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean; id: string };
export type ParsedShadows = { kind: "box" | "text"; shadows: ParsedShadow[]; warnings: string[] };

/** Reads a `box-shadow` or `text-shadow` value. */
export function parseShadows(input: string): ParsedShadows | null {
  const { property, value: written } = unwrap(input, /shadow\s*:/i);
  if (!written || /gradient\(/i.test(written)) return null;
  const warnings: string[] = [];
  const value = withoutVariables(written, warnings);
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
