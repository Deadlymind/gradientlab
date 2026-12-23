import { type Hue, type Space, formatColor, fromSpace, mixSpace, rgbToHex, round, toSpace } from "./color";
import { type Finish, finishCss, plainFinish } from "./finish";

export type GradientType = "linear" | "radial" | "conic";
export type RadialSize = "closest-side" | "closest-corner" | "farthest-side" | "farthest-corner";
export type Ease = "linear" | "ease-in-out" | "ease-in" | "ease-out";

export const GRADIENT_TYPES: GradientType[] = ["linear", "radial", "conic"];
export const RADIAL_SIZES: RadialSize[] = ["closest-side", "closest-corner", "farthest-side", "farthest-corner"];
export const SPACES: Space[] = ["srgb", "oklch", "oklab"];
export const HUES: Hue[] = ["shorter", "longer", "increasing", "decreasing"];
export const EASES: Ease[] = ["linear", "ease-in-out", "ease-in", "ease-out"];

export type GradientStop = { id: string; color: string; alpha: number; /** 0-100 along the gradient */ pos: number };

export type GradientLayer = {
  id: string;
  type: GradientType;
  repeating: boolean;
  visible: boolean;
  /** Line angle for linear gradients, start angle for conic ones (degrees). */
  angle: number;
  shape: "circle" | "ellipse";
  size: RadialSize;
  /** Centre for radial and conic gradients, in percent. */
  x: number;
  y: number;
  space: Space;
  hue: Hue;
  /** Bake an OKLCH blend into extra sRGB stops. */
  smooth: boolean;
  smoothSteps: number;
  ease: Ease;
  /** Stop positions are stored as 0-100 and multiplied by scale/100 on output (the tile size when repeating). */
  scale: number;
  unit: "%" | "px";
  stops: GradientStop[];
};

export type GradientDesign = { layers: GradientLayer[]; activeId: string } & Finish;

/** No more than this many layers and stops, so that shared and imported designs stay workable. */
export const MAX_LAYERS = 8;
export const MAX_STOPS = 40;

export const makeGradient = (layers: GradientLayer[], finish: Partial<Finish> = {}): GradientDesign => ({ layers, activeId: layers[0].id, ...plainFinish(), ...finish });

export const activeLayer = (design: GradientDesign): GradientLayer => design.layers.find((l) => l.id === design.activeId) ?? design.layers[0];

export const uid = () => Math.random().toString(36).slice(2, 9);

export function makeStop(color: string, pos: number, alpha = 1): GradientStop {
  return { id: uid(), color, alpha, pos };
}

export function makeLayer(partial: Partial<GradientLayer> = {}): GradientLayer {
  return {
    id: uid(),
    type: "linear",
    repeating: false,
    visible: true,
    angle: 135,
    shape: "ellipse",
    size: "farthest-corner",
    x: 50,
    y: 50,
    space: "srgb",
    hue: "shorter",
    smooth: false,
    smoothSteps: 5,
    ease: "ease-in-out",
    scale: 100,
    unit: "%",
    stops: [makeStop("#5b2bff", 0), makeStop("#00c2ff", 100)],
    ...partial,
  };
}

const EASE_FN: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  "ease-in-out": (t) => t * t * (3 - 2 * t),
  "ease-in": (t) => t * t,
  "ease-out": (t) => 1 - (1 - t) * (1 - t),
};

export type FlatStop = { color: string; alpha: number; pos: number };

export function sortedStops(layer: GradientLayer): GradientStop[] {
  return layer.stops.map((s, i) => ({ s, i })).sort((a, b) => a.s.pos - b.s.pos || a.i - b.i).map((e) => e.s);
}

/** The colour of a layer's stop list at a position (0-100), blended the way the layer blends. */
export function colorAt(layer: GradientLayer, pos: number): { color: string; alpha: number } {
  const stops = sortedStops(layer);
  if (stops.length === 0) return { color: "#808080", alpha: 1 };
  if (pos <= stops[0].pos) return { color: stops[0].color, alpha: stops[0].alpha };
  const last = stops[stops.length - 1];
  if (pos >= last.pos) return { color: last.color, alpha: last.alpha };
  const i = stops.findIndex((s) => s.pos > pos);
  const a = stops[i - 1];
  const b = stops[i];
  const space = layer.smooth ? "oklch" : layer.space;
  const t = (pos - a.pos) / (b.pos - a.pos || 1);
  const v = fromSpace(mixSpace(toSpace(a.color, a.alpha, space), toSpace(b.color, b.alpha, space), t, space, layer.smooth ? "shorter" : layer.hue), space);
  return { color: rgbToHex(v[0], v[1], v[2]), alpha: round(v[3], 2) };
}

export const sameColor = (a: Omit<FlatStop, "pos">, b: Omit<FlatStop, "pos">): boolean => a.color.toLowerCase() === b.color.toLowerCase() && a.alpha === b.alpha;

/** Inserts blended stops between each pair of stops. With `every` also where they change nothing. */
function smoothed(stops: readonly FlatStop[], perSegment: number, ease: (t: number) => number, every: boolean): FlatStop[] {
  return stops.flatMap((stop, i) => {
    const next = stops[i + 1];
    if (!next || (!every && (next.pos - stop.pos < 0.01 || sameColor(stop, next)))) return [stop];
    const [a, b] = [toSpace(stop.color, stop.alpha, "oklch"), toSpace(next.color, next.alpha, "oklch")];
    const between = Array.from({ length: perSegment }, (_, k): FlatStop => {
      const t = (k + 1) / (perSegment + 1);
      const v = fromSpace(mixSpace(a, b, ease(t), "oklch"), "oklch");
      return { color: rgbToHex(v[0], v[1], v[2]), alpha: round(v[3], 3), pos: stop.pos + (next.pos - stop.pos) * t };
    });
    return [stop, ...between];
  });
}

/**
 * The stops a layer really outputs: sorted, and expanded when "smooth" is on. Positions stay 0-100.
 * With `every` the number of stops depends on nothing but the settings, which a movement between two states needs.
 */
export function outputStops(layer: GradientLayer, every = false): FlatStop[] {
  const base: FlatStop[] = sortedStops(layer).map((s) => ({ color: s.color, alpha: s.alpha, pos: s.pos }));
  if (!layer.smooth) return base;
  return smoothed(base, Math.max(1, Math.round(layer.smoothSteps)), EASE_FN[layer.ease], every);
}

/** The interpolation space the browser uses between the output stops. */
export function outputSpace(layer: GradientLayer): Space {
  return layer.smooth ? "srgb" : layer.space;
}

export type LayerCssOptions = {
  /** Override how a stop colour is written, for example as a custom property. */
  color?: (stop: FlatStop, index: number) => string;
  /** The same for a position, already with its unit. */
  at?: (position: string, index: number) => string;
  angle?: string;
  x?: string;
  y?: string;
  every?: boolean;
  /** Whether a colour changes while somebody watches. */
  moving?: boolean;
};

/** The unit that the positions of a layer are written in. A conic gradient has no pixels. */
export const unitOf = (layer: GradientLayer): "%" | "px" => (layer.type === "conic" ? "%" : layer.unit);
/** Where a stop lies in the units of the layer. */
export const placeOf = (layer: GradientLayer, pos: number): number => round((pos * layer.scale) / 100);

export function layerCss(layer: GradientLayer, options: LayerCssOptions = {}): string {
  const stops = outputStops(layer, options.every);
  const unit = unitOf(layer);
  const stopText = stops
    .map((s, i) => {
      const place = `${placeOf(layer, s.pos)}${unit}`;
      return `${options.color ? options.color(s, i) : formatColor(s.color, s.alpha)} ${options.at ? options.at(place, i) : place}`;
    })
    .join(", ");
  const space = outputSpace(layer);
  // A colour that moves is no plain RGB colour any more, and between such colours a browser blends in OKLab unless told otherwise.
  const method = space === "srgb" ? (options.moving ? "in srgb" : "") : `in ${space}${space === "oklch" && layer.hue !== "shorter" ? ` ${layer.hue} hue` : ""}`;
  const at = layer.x === 50 && layer.y === 50 && !options.x && !options.y ? "" : `at ${options.x ?? `${round(layer.x)}%`} ${options.y ?? `${round(layer.y)}%`}`;
  let head: string[];
  if (layer.type === "linear") head = [options.angle ?? `${round(layer.angle)}deg`, method];
  else if (layer.type === "radial") {
    const size = layer.size === "farthest-corner" ? "" : layer.size;
    head = [layer.shape === "circle" ? "circle" : size ? "ellipse" : "", size, at, method];
  } else head = [`from ${options.angle ?? `${round(layer.angle)}deg`}`, at, method];
  const config = head.filter(Boolean).join(" ");
  return `${layer.repeating ? "repeating-" : ""}${layer.type}-gradient(${config ? `${config}, ` : ""}${stopText})`;
}

export function visibleLayers(design: Pick<GradientDesign, "layers">): GradientLayer[] {
  return design.layers.filter((l) => l.visible && l.stops.length > 0);
}

/** The colours alone, top layer first. */
export function layersCss(layers: readonly GradientLayer[]): string {
  return layers.length ? layers.map((l) => layerCss(l)).join(", ") : "none";
}

/** The full `background-image` value, top layer first. */
export function gradientCss(design: GradientDesign): string {
  return [...finishCss(design), ...visibleLayers(design).map((l) => layerCss(l))].join(", ") || "none";
}

// --- Geometry shared by the PNG rasteriser and the SVG export ---------------------------------

export function radialRadii(layer: GradientLayer, w: number, h: number): [number, number] {
  const cx = (layer.x / 100) * w;
  const cy = (layer.y / 100) * h;
  const dx = [Math.abs(cx), Math.abs(w - cx)];
  const dy = [Math.abs(cy), Math.abs(h - cy)];
  const far = layer.size.startsWith("farthest");
  const pick = far ? Math.max : Math.min;
  let rx: number;
  let ry: number;
  if (layer.shape === "circle") {
    if (layer.size.endsWith("side")) rx = ry = pick(dx[0], dx[1], dy[0], dy[1]);
    else rx = ry = Math.hypot(pick(dx[0], dx[1]), pick(dy[0], dy[1]));
  } else {
    rx = pick(dx[0], dx[1]);
    ry = pick(dy[0], dy[1]);
    if (layer.size.endsWith("corner")) {
      rx *= Math.SQRT2;
      ry *= Math.SQRT2;
    }
  }
  return [Math.max(rx, 0.01), Math.max(ry, 0.01)];
}

/** Length of the gradient line of a linear gradient, as defined by CSS. */
export function linearLength(angle: number, w: number, h: number): number {
  const a = (angle * Math.PI) / 180;
  return Math.max(Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)), 0.01);
}

/** Stop positions as fractions of the gradient line (or ray, or full turn). */
export function stopFractions(layer: GradientLayer, w: number, h: number): { stops: FlatStop[]; fractions: number[] } {
  const stops = outputStops(layer);
  let length = 100;
  if (layer.unit === "px" && layer.type !== "conic") {
    length = layer.type === "linear" ? linearLength(layer.angle, w, h) : radialRadii(layer, w, h)[0];
  }
  return { stops, fractions: stops.map((s) => (s.pos * layer.scale) / 100 / length) };
}

