import { t } from "@/i18n";
import { parseColor, round } from "./color";
import { MAX_BLOBS, type MeshBlob, makeBlob } from "./designs";
import type { Veil } from "./finish";
import { type FlatStop, type GradientLayer, type GradientType, HUES, MAX_LAYERS, MAX_STOPS, RADIAL_SIZES, type RadialSize, SPACES, colorAt, makeLayer, makeStop, uid } from "./gradient";
import { type Found, findDeclaration, inside, plainName, splitTopLevel } from "./sheet";
import { thinned } from "./stops";
import type { Hue, Space } from "./color";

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

// --- Whole gradients ------------------------------------------------------------------------

type Flat = { hex: string; alpha: number };
const GRADIENT = /(repeating-)?(linear|radial|conic)-gradient\(/i;

const says = (value: string, pattern: RegExp) => splitTopLevel(value, ",").every((one) => pattern.test(one));
/** A gradient fills its box anyway. */
const fills = (value: string) => says(value, /^(auto|cover|contain|100%)(\s+(auto|100%))?$/i);
const rests = (value: string) => !/(^|[\s,])[+-]?[\d.]*[1-9][\d.]*(px|r?em|ch|pt|cm|mm|in|v\w+)\b/i.test(value);
const none = (value: string) => says(value, /^(none|normal|initial|unset)\b/i);
/** What else in a rule changes how a gradient looks, and when it says nothing after all. The lab has none of it. */
const BESIDE: Record<string, (value: string) => boolean> = {
  "background-size": fills,
  "background-position": rests,
  "background-blend-mode": none,
  "background-clip": (value) => !/\btext\b/i.test(value),
  "clip-path": none,
  "border-radius": (value) => !value.includes("/"),
  animation: none,
  "animation-name": none,
  filter: (value) => none(value) || /progid:|alpha\(/i.test(value),
  opacity: (value) => parseFloat(value) >= (value.endsWith("%") ? 100 : 1),
  "mix-blend-mode": none,
  "box-shadow": none,
  "text-shadow": none,
};

/** The words of a `background` shorthand around the picture: a colour, and where and how large the picture is. */
function readShorthand(words: string, left: Set<string>): Flat | null {
  // A slash inside a colour is about its opacity.
  const [place, size] = words.replace(/\((?:[^()]|\([^()]*\))*\)/g, "()").split("/");
  if (size && !fills(/^\s*\S+(\s+(auto|[\d.]+\S*))?/i.exec(size)?.[0].trim() ?? "auto")) left.add("background-size");
  if (!rests(place)) left.add("background-position");
  for (const word of splitTopLevel(words, " ")) {
    const colour = parseColor(word);
    if (colour) return colour;
  }
  return null;
}

/** All gradients of the declaration that counts, the flat colour below them, and what the lab does not take over. */
function readLayers(input: string): { layers: GradientLayer[]; ground: Flat | null; warnings: string[] } | null {
  const found = findDeclaration(input, (one) => GRADIENT.test(one.value));
  if (!found) return null;
  const warnings = [...found.warnings];
  const layers: GradientLayer[] = [];
  const left = new Set<string>();
  let ground: Flat | null = null;
  let more = found.more;
  const parts = splitTopLevel(found.value, ",");
  for (const [index, part] of parts.entries()) {
    // The rest of a `background` shorthand (no-repeat, fixed, center / cover, a colour) stands around the gradient.
    const open = GRADIENT.exec(part);
    const last = index === parts.length - 1;
    if (!open) {
      const colour = last ? readShorthand(part, left) : null;
      ground = colour ?? ground;
      if (!colour || /\b(url|image|image-set|cross-fade|element|paint)\(/i.test(part)) warnings.push(t("\"{part}\" is not a gradient and was skipped.", { part: part.length > 40 ? `${part.slice(0, 40)}…` : part }));
      continue;
    }
    const before = part.slice(0, open.index);
    const start = open.index + open[0].length;
    const body = inside(part, start);
    const after = part.slice(start + body.length + 1);
    const layer = parseLayer(open[2].toLowerCase() as GradientType, Boolean(open[1]), body, warnings, /-(webkit|moz|o|ms)-$/i.test(before));
    if (layer) layers.push(layer);
    // Two pictures in one place: a comma or a semicolon is missing between them.
    if (GRADIENT.test(after)) more = true;
    else ground = (last ? readShorthand(`${before} ${after}`, left) : null) ?? ground;
  }
  if (!layers.length) return null;

  const { rule, at, property } = found;
  if (plainName(property).startsWith("background")) {
    // A `background` takes back every colour that was set before it.
    const beside = rule.findLast((one, index) => one.property === "background-color" && (property !== "background" || index > at));
    const colour = beside && parseColor(beside.value);
    if (beside && !colour) warnings.push(t("Could not read the colour \"{color}\".", { color: beside.value }));
    ground = colour ?? ground;
  }
  for (const [name, harmless] of Object.entries(BESIDE)) {
    const beside = rule.findLast((one) => plainName(one.property) === name);
    if (beside && !harmless(beside.value)) left.add(name);
  }
  if (left.size) warnings.push(t("Left out, so it may look different here: {list}", { list: [...left].join(", ") }));
  if (more) warnings.push(t("There is more than one gradient in this code. The first one was taken."));
  return { layers, ground, warnings };
}

/** Reads a `background` / `background-image` value made of one or more CSS gradients. */
export function parseGradient(input: string): ParsedGradient | null {
  const read = readLayers(input);
  if (!read) return null;
  const { ground, warnings } = read;
  let { layers } = read;
  // A colour below them only shows where all of them let light through.
  if (ground?.alpha && layers.every((layer) => layer.stops.some((stop) => stop.alpha < 1))) layers = [...layers, makeLayer({ stops: [makeStop(ground.hex, 0, ground.alpha), makeStop(ground.hex, 100, ground.alpha)] })];
  if (layers.length > MAX_LAYERS) warnings.push(t("Only the first {count} layers were taken. More do not fit.", { count: MAX_LAYERS }));
  return { layers: layers.slice(0, MAX_LAYERS), warnings };
}

export type ParsedMesh = { base: string; blobs: MeshBlob[]; veil: Veil | null; warnings: string[] };

const isFlat = ({ stops }: GradientLayer) => stops.every((stop) => stop.color === stops[0].color && stop.alpha === stops[0].alpha);
/** A light that fades from its colour to nothing, as `meshLayers` writes it. */
const isLamp = ({ type, repeating, shape, size, space, unit, scale, x, y, stops }: GradientLayer) =>
  type === "radial" && !repeating && shape === "ellipse" && size === "farthest-corner" && space === "srgb" && unit === "%" && scale === 100 && x >= -20 && x <= 120 && y >= -20 && y <= 120 && stops.length === 2 && stops[0].pos === 0 && stops[1].alpha === 0 && stops[1].pos >= 10;

/** Reads the code of a mesh: lamps that fade out over one flat colour. Null when it is anything else. */
export function parseMesh(input: string): ParsedMesh | null {
  const read = readLayers(input);
  const ground = read?.ground;
  if (!read || ground?.alpha !== 1) return null;
  const { layers, warnings } = read;
  const veiled = layers[0].type === "linear" && isFlat(layers[0]);
  const lamps = veiled ? layers.slice(1) : layers;
  if (lamps.length < 2 || lamps.length > MAX_BLOBS || !lamps.every(isLamp)) return null;
  return {
    base: ground.hex,
    blobs: lamps.map(({ x, y, stops: [light, dark] }) => makeBlob(light.color, x, y, dark.pos, light.alpha)),
    veil: veiled ? { color: layers[0].stops[0].color, alpha: layers[0].stops[0].alpha } : null,
    warnings,
  };
}

// --- Shadows --------------------------------------------------------------------------------

export type ParsedShadow = { x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean; id: string };
export type ParsedShadows = { kind: "box" | "text"; shadows: ParsedShadow[]; warnings: string[] };

/** The property `wanted` first, then any shadow, then whatever the text begins with. */
function findShadow(input: string, wanted?: "box" | "text"): Found | null {
  const own = wanted === "text" ? /text-?shadow$/ : /box-?shadow$/;
  return (wanted ? findDeclaration(input, ({ property }) => own.test(property)) : null) ?? findDeclaration(input, ({ property }) => /shadow$/.test(property)) ?? findDeclaration(input, () => true);
}

/** Reads a `box-shadow` or `text-shadow` value. */
export function parseShadows(input: string, wanted?: "box" | "text"): ParsedShadows | null {
  const found = findShadow(input, wanted);
  if (!found || /gradient\(/i.test(found.value)) return null;
  const { property, value } = found;
  const warnings = [...found.warnings];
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
  if (found.more) warnings.push(t("There is more than one set of shadows in this code. The first one was taken."));
  return { kind: /text-?shadow$/.test(property) ? "text" : "box", shadows, warnings };
}
