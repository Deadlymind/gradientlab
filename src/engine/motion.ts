/** Movement between two states: which values differ, what lies between them, and the CSS that moves them. */
import { formatColor, formatOklab, mixColors, round } from "./color";
import type { MeshBlob, MeshDesign } from "./designs";
import { type Motion, type MotionEase, type Moved, finishCss } from "./finish";
import { type GradientDesign, type GradientLayer, type GradientStop, colorAt, layerCss, outputSpace, outputStops, placeOf, sameColor, unitOf } from "./gradient";

export type Side = "start" | "end";

const LAYER_KEYS = ["angle", "x", "y"] as const;
const STOP_KEYS = ["color", "alpha", "pos"] as const;
const BLOB_KEYS = ["x", "y", "color", "alpha", "size"] as const;

/** The values of `after` that are not those of `before`. */
function difference<T extends object>(before: T, after: T, keys: readonly (keyof T & keyof Moved)[]): Moved {
  const found: Record<string, unknown> = {};
  for (const key of keys) if (before[key] !== after[key]) found[key] = after[key];
  return found as Moved;
}

const apply = <T extends object>(item: T, moved: Moved | undefined): T => (moved ? { ...item, ...moved } : item);

const kept = (to: Motion["to"]): Motion["to"] => Object.fromEntries(Object.entries(to).filter(([, moved]) => Object.keys(moved).length > 0));

// --- The end as a design of its own --------------------------------------------------------------

export function gradientEnd(design: GradientDesign): GradientDesign {
  const { to } = design.motion;
  return { ...design, layers: design.layers.map((layer) => ({ ...apply(layer, to[layer.id]), stops: layer.stops.map((stop) => apply(stop, to[stop.id])) })) };
}

export function meshEnd(design: MeshDesign): MeshDesign {
  const { to } = design.motion;
  return { ...design, base: to.base?.color ?? design.base, blobs: design.blobs.map((blob) => apply(blob, to[blob.id])) };
}

/** Takes an edit of one state back into the design. What cannot move, such as the type or the number of stops, counts for both. */
export function writeGradient(design: GradientDesign, edited: GradientDesign, side: Side): GradientDesign {
  const other = side === "end" ? design : gradientEnd(design);
  const to: Motion["to"] = {};
  const layers = edited.layers.map((layer): GradientLayer => {
    const opposite = other.layers.find((one) => one.id === layer.id);
    if (!opposite) return layer;
    const [start, end] = side === "end" ? [opposite, layer] : [layer, opposite];
    to[layer.id] = difference(start, end, LAYER_KEYS);
    const stops = layer.stops.map((stop): GradientStop => {
      // A stop that is new here gets the colour the other state already has in that place.
      const twin = opposite.stops.find((one) => one.id === stop.id) ?? { ...stop, ...colorAt(opposite, stop.pos) };
      const [before, after] = side === "end" ? [twin, stop] : [stop, twin];
      to[stop.id] = difference(before, after, STOP_KEYS);
      return { ...stop, color: before.color, alpha: before.alpha, pos: before.pos };
    });
    return { ...layer, angle: start.angle, x: start.x, y: start.y, stops };
  });
  return { ...edited, layers, motion: { ...edited.motion, to: kept(to) } };
}

export function writeMesh(design: MeshDesign, edited: MeshDesign, side: Side): MeshDesign {
  const other = side === "end" ? design : meshEnd(design);
  const [baseStart, baseEnd] = side === "end" ? [other.base, edited.base] : [edited.base, other.base];
  const to: Motion["to"] = { base: baseStart === baseEnd ? {} : { color: baseEnd } };
  const blobs = edited.blobs.map((blob): MeshBlob => {
    const twin = other.blobs.find((one) => one.id === blob.id) ?? blob;
    const [before, after] = side === "end" ? [twin, blob] : [blob, twin];
    to[blob.id] = difference(before, after, BLOB_KEYS);
    return before === blob ? blob : { ...blob, x: before.x, y: before.y, color: before.color, alpha: before.alpha, size: before.size };
  });
  return { ...edited, base: baseStart, blobs, motion: { ...edited.motion, to: kept(to) } };
}

/** A first end that is easy to see, for a design that does not move yet. What is there already stays. */
export function withMovement<T extends GradientDesign | MeshDesign>(design: T): T {
  const known = new Set("layers" in design ? design.layers.flatMap((layer) => [layer.id, ...layer.stops.map((stop) => stop.id)]) : ["base", ...design.blobs.map((blob) => blob.id)]);
  const to = Object.fromEntries(Object.entries(design.motion.to).filter(([id]) => known.has(id)));
  if (!Object.keys(to).length) {
    if ("layers" in design) {
      for (const layer of design.layers) {
        if (layer.type === "radial") to[layer.id] = layer.x === 50 && layer.y === 50 ? { x: 28, y: 30 } : { x: round(100 - layer.x), y: round(100 - layer.y) };
        else {
          const by = layer.type === "linear" ? 90 : 180;
          to[layer.id] = { angle: layer.angle + by <= 360 ? layer.angle + by : layer.angle - by };
        }
      }
    } else {
      // Every lamp goes on by a third of a turn around the middle.
      const [cos, sin] = [Math.cos((Math.PI * 2) / 3), Math.sin((Math.PI * 2) / 3)];
      const keep = (v: number) => round(Math.min(96, Math.max(4, v)), 1);
      design.blobs.forEach(({ id, x, y }, i) => {
        // One in the very middle would only turn on the spot.
        const [dx, dy] = Math.hypot(x - 50, y - 50) < 6 ? [30 * Math.cos(i), 30 * Math.sin(i)] : [x - 50, y - 50];
        to[id] = { x: keep(50 + dx * cos - dy * sin), y: keep(50 + dx * sin + dy * cos) };
      });
    }
  }
  return { ...design, motion: { ...design.motion, to } };
}

// --- A moment in between ---------------------------------------------------------------------------

const between = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * The design as it looks at that moment. Stops are paired by their order, not by who they are: a stop that
 * overtakes another one cannot be written in CSS, where the order of the stops is fixed. Extra stops of the
 * smooth mode are written out, because the browser moves each of them on its own.
 */
export function gradientAt(design: GradientDesign, p: number): GradientDesign {
  if (p <= 0 || !Object.keys(design.motion.to).length) return design;
  const end = gradientEnd(design);
  if (p >= 1) return end;
  const layers = design.layers.map((layer, i): GradientLayer => {
    const last = end.layers[i];
    const after = outputStops(last, true);
    const stops = outputStops(layer, true).map((stop, n) => {
      const mix = mixColors({ hex: stop.color, alpha: stop.alpha }, { hex: after[n].color, alpha: after[n].alpha }, p, "oklab");
      return { id: `${layer.id}-${n}`, color: mix.hex, alpha: mix.alpha, pos: between(stop.pos, after[n].pos, p) };
    });
    return { ...layer, smooth: false, space: outputSpace(layer), angle: between(layer.angle, last.angle, p), x: between(layer.x, last.x, p), y: between(layer.y, last.y, p), stops };
  });
  return { ...design, layers };
}

/** Colours travel through OKLab, as the browser takes them. */
export function meshAt(design: MeshDesign, p: number): MeshDesign {
  if (p <= 0) return design;
  const end = meshEnd(design);
  if (p >= 1) return end;
  const base = mixColors({ hex: design.base, alpha: 1 }, { hex: end.base, alpha: 1 }, p, "oklab").hex;
  const blobs = design.blobs.map((blob, i) => {
    const last = end.blobs[i];
    const mix = mixColors({ hex: blob.color, alpha: blob.alpha }, { hex: last.color, alpha: last.alpha }, p, "oklab");
    return { ...blob, x: between(blob.x, last.x, p), y: between(blob.y, last.y, p), size: between(blob.size, last.size, p), color: mix.hex, alpha: mix.alpha };
  });
  return { ...design, base, blobs };
}

const CURVES: Record<MotionEase, readonly [number, number, number, number]> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

/** How far the movement has come after the share `time` of its duration, by the curve that CSS uses for this word. */
export function eased(ease: MotionEase, time: number): number {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  const [x1, y1, x2, y2] = CURVES[ease];
  const bezier = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (bezier(x1, x2, middle) < time) low = middle;
    else high = middle;
  }
  return bezier(y1, y2, (low + high) / 2);
}

// --- CSS ---------------------------------------------------------------------------------------------

type Property = { name: string; syntax: "<angle>" | "<color>" | "<percentage>" | "<length>"; from: string; to: string };
const NOTHING: Record<Property["syntax"], string> = { "<angle>": "0deg", "<color>": "#000", "<percentage>": "0%", "<length>": "0px" };

/** Collects the values that move, and hands out what to write in their place. */
class Moving {
  readonly properties: Property[] = [];

  value(name: string, syntax: Property["syntax"], from: string, to: string): string {
    if (from === to) return from;
    this.properties.push({ name: `--${name}`, syntax, from, to });
    return `var(--${name})`;
  }

  color(name: string, a: { color: string; alpha: number }, b: { color: string; alpha: number }): string {
    if (sameColor(a, b)) return formatColor(a.color, a.alpha);
    return this.value(name, "<color>", formatColor(a.color, a.alpha), formatOklab(b.color, b.alpha));
  }
}

const percent = (v: number) => `${round(v)}%`;

function movingLayer(moving: Moving, name: string, a: GradientLayer, b: GradientLayer): string {
  const [startStops, endStops] = [outputStops(a, true), outputStops(b, true)];
  const unit = unitOf(a);
  const length = unit === "px" ? "<length>" : "<percentage>";
  return layerCss(a, {
    every: true,
    moving: startStops.some((stop, i) => !sameColor(stop, endStops[i])),
    angle: a.type === "radial" ? undefined : moving.value(`${name}-angle`, "<angle>", `${round(a.angle)}deg`, `${round(b.angle)}deg`),
    x: a.type === "linear" || a.x === b.x ? undefined : moving.value(`${name}-x`, "<percentage>", percent(a.x), percent(b.x)),
    y: a.type === "linear" || a.y === b.y ? undefined : moving.value(`${name}-y`, "<percentage>", percent(a.y), percent(b.y)),
    color: (stop, i) => moving.color(`${name}-stop-${i + 1}`, stop, endStops[i]),
    at: (place, i) => moving.value(`${name}-stop-${i + 1}-at`, length, place, `${placeOf(b, endStops[i].pos)}${unit}`),
  });
}

function movingBlob(moving: Moving, name: string, a: MeshBlob, b: MeshBlob): string {
  const x = moving.value(`${name}-x`, "<percentage>", percent(a.x), percent(b.x));
  const y = moving.value(`${name}-y`, "<percentage>", percent(a.y), percent(b.y));
  const size = moving.value(`${name}-size`, "<percentage>", percent(a.size), percent(b.size));
  return `radial-gradient(at ${x} ${y}, ${moving.color(name, a, b)} 0%, transparent ${size})`;
}

export type MotionOptions = {
  /** What the rule applies to. */
  selector: string;
  /** Start of all names, so that two movements on one page keep out of each other's way. */
  prefix?: string;
  /** Lets the parts inside follow the values too, such as the lamps on the stage. */
  inherits?: boolean;
  /** Leaves the rule for people who want less movement out, for a preview that somebody started. */
  always?: boolean;
};

/** A name made of a selector. With a dot or a space in it, a browser would throw the whole animation away. */
const nameOf = (selector: string) => selector.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "");

const list = (images: readonly string[]) => (images.length > 1 ? `\n    ${images.join(",\n    ")}` : ` ${images[0] ?? "none"}`);

function write(moving: Moving, declarations: readonly string[], direct: readonly [string, string][], motion: Motion, { selector, prefix, inherits = false, always = false }: MotionOptions): string {
  const { properties } = moving;
  const name = `${prefix ?? nameOf(selector)}-moves`;
  const loop = { back: "infinite alternate", again: "infinite", once: "forwards" }[motion.loop];
  const blocks = [
    ...(properties.length ? [properties.map((one) => `@property ${one.name} { syntax: "${one.syntax}"; inherits: ${inherits}; initial-value: ${NOTHING[one.syntax]}; }`).join("\n")] : []),
    `${selector} {\n${[...properties.map((one) => `${one.name}: ${one.from};`), ...declarations, `animation: ${name} ${round(motion.seconds, 2)}s ${motion.ease} ${loop};`].map((line) => `  ${line}`).join("\n")}\n}`,
    `@keyframes ${name} {\n  to {\n${[...direct, ...properties.map((one) => [one.name, one.to] as const)].map(([key, value]) => `    ${key}: ${value};`).join("\n")}\n  }\n}`,
    ...(always ? [] : [`@media (prefers-reduced-motion: reduce) {\n  ${selector} {\n    animation: none;\n  }\n}`]),
  ];
  return blocks.join("\n\n");
}

/** The whole rule with its movement, or null when start and end are the same. */
export function gradientMotionCss(design: GradientDesign, options: MotionOptions): string | null {
  const prefix = options.prefix ?? nameOf(options.selector);
  const end = gradientEnd(design);
  const moving = new Moving();
  const visible = design.layers.flatMap((layer, i) => (layer.visible && layer.stops.length ? [[layer, end.layers[i]] as const] : []));
  const images = visible.map(([a, b], i) => movingLayer(moving, visible.length > 1 ? `${prefix}-${i + 1}` : prefix, a, b));
  if (!moving.properties.length) return null;
  return write(moving, [`background:${list([...finishCss(design), ...images])};`], [], design.motion, options);
}

export function meshMotionCss(design: MeshDesign, options: MotionOptions & { lamp?: string }): string | null {
  const end = meshEnd(design);
  const moving = new Moving();
  const images = design.blobs.map((blob, i) => movingBlob(moving, `${options.lamp ?? "lamp"}-${i + 1}`, blob, end.blobs[i]));
  const direct: [string, string][] = design.base.toLowerCase() === end.base.toLowerCase() ? [] : [["background-color", formatOklab(end.base)]];
  if (!moving.properties.length && !direct.length) return null;
  return write(moving, [`background-color: ${design.base};`, `background-image:${list([...finishCss(design), ...images])};`], direct, design.motion, options);
}
