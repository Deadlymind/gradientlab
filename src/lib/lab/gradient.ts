import { type Hue, type Space, type Vec4, formatColor, fromSpace, mixSpace, rgbToHex, round, toSpace } from "./color";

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

export type GradientDesign = { layers: GradientLayer[]; activeId: string };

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

/** Inserts `perSegment` blended stops between each pair of stops. */
function subdivide(stops: FlatStop[], perSegment: number, space: Space, hue: Hue, ease: (t: number) => number, minSpan = 0.01): FlatStop[] {
  const out: FlatStop[] = [];
  stops.forEach((stop, i) => {
    out.push(stop);
    const next = stops[i + 1];
    if (!next || next.pos - stop.pos < minSpan) return;
    // Two equal colours are flat, except in OKLCH with the longer hue arc, which runs a full colour circle between them.
    if (next.color.toLowerCase() === stop.color.toLowerCase() && next.alpha === stop.alpha && !(space === "oklch" && hue === "longer")) return;
    const a = toSpace(stop.color, stop.alpha, space);
    const b = toSpace(next.color, next.alpha, space);
    for (let k = 1; k <= perSegment; k++) {
      const t = k / (perSegment + 1);
      const v = fromSpace(mixSpace(a, b, ease(t), space, hue), space);
      out.push({ color: rgbToHex(v[0], v[1], v[2]), alpha: round(v[3], 3), pos: stop.pos + (next.pos - stop.pos) * t });
    }
  });
  return out;
}

/** The stops a layer really outputs: sorted, and expanded when "smooth" is on. Positions stay 0-100. */
export function outputStops(layer: GradientLayer): FlatStop[] {
  const base: FlatStop[] = sortedStops(layer).map((s) => ({ color: s.color, alpha: s.alpha, pos: s.pos }));
  if (!layer.smooth) return base;
  return subdivide(base, Math.max(1, Math.round(layer.smoothSteps)), "oklch", "shorter", EASE_FN[layer.ease]);
}

/** The interpolation space the browser uses between the output stops. */
export function outputSpace(layer: GradientLayer): Space {
  return layer.smooth ? "srgb" : layer.space;
}

export type LayerCssOptions = {
  /** Override how a stop colour is written, for example as a custom property. */
  color?: (stop: FlatStop, index: number) => string;
  angle?: string;
};

export function layerCss(layer: GradientLayer, options: LayerCssOptions = {}): string {
  const stops = outputStops(layer);
  const unit = layer.type === "conic" ? "%" : layer.unit;
  const stopText = stops
    .map((s, i) => `${options.color ? options.color(s, i) : formatColor(s.color, s.alpha)} ${round((s.pos * layer.scale) / 100)}${unit}`)
    .join(", ");
  const space = outputSpace(layer);
  const method = space === "srgb" ? "" : `in ${space}${space === "oklch" && layer.hue !== "shorter" ? ` ${layer.hue} hue` : ""}`;
  const at = layer.x === 50 && layer.y === 50 ? "" : `at ${round(layer.x)}% ${round(layer.y)}%`;
  let head: string[];
  if (layer.type === "linear") head = [options.angle ?? `${round(layer.angle)}deg`, method];
  else if (layer.type === "radial") {
    const size = layer.size === "farthest-corner" ? "" : layer.size;
    head = [layer.shape === "circle" ? "circle" : size ? "ellipse" : "", size, at, method];
  } else head = [`from ${options.angle ?? `${round(layer.angle)}deg`}`, at, method];
  const config = head.filter(Boolean).join(" ");
  return `${layer.repeating ? "repeating-" : ""}${layer.type}-gradient(${config ? `${config}, ` : ""}${stopText})`;
}

export function visibleLayers(design: GradientDesign): GradientLayer[] {
  return design.layers.filter((l) => l.visible && l.stops.length > 0);
}

/** The full `background-image` value, top layer first. */
export function gradientCss(design: GradientDesign): string {
  const layers = visibleLayers(design);
  return layers.length ? layers.map((l) => layerCss(l)).join(", ") : "none";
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
function stopFractions(layer: GradientLayer, w: number, h: number): { stops: FlatStop[]; fractions: number[] } {
  const stops = outputStops(layer);
  let length = 100;
  if (layer.unit === "px" && layer.type !== "conic") {
    length = layer.type === "linear" ? linearLength(layer.angle, w, h) : radialRadii(layer, w, h)[0];
  }
  return { stops, fractions: stops.map((s) => (s.pos * layer.scale) / 100 / length) };
}

type Lut = { data: Float32Array; start: number; end: number; size: number };

function buildLut(layer: GradientLayer, w: number, h: number, size = 1024): Lut {
  const { stops, fractions } = stopFractions(layer, w, h);
  const space = outputSpace(layer);
  const vecs: Vec4[] = stops.map((s) => toSpace(s.color, s.alpha, space));
  const start = fractions[0] ?? 0;
  const end = fractions[fractions.length - 1] ?? 1;
  const data = new Float32Array(size * 4);
  let seg = 0;
  for (let i = 0; i < size; i++) {
    const t = start + ((end - start) * i) / (size - 1);
    while (seg < fractions.length - 2 && t >= fractions[seg + 1]) seg++;
    const a = vecs[seg];
    const b = vecs[Math.min(seg + 1, vecs.length - 1)];
    const span = fractions[Math.min(seg + 1, fractions.length - 1)] - fractions[seg];
    const local = span > 1e-9 ? Math.min(1, Math.max(0, (t - fractions[seg]) / span)) : 1;
    const [r, g, bl, al] = fromSpace(mixSpace(a, b, local, space, layer.hue), space);
    data.set([r, g, bl, al], i * 4);
  }
  // Before the first stop the first stop's colour shows, also when the second stop shares its position.
  if (vecs.length && !(layer.repeating && end - start > 1e-9)) data.set(fromSpace(vecs[0], space), 0);
  return { data, start, end, size };
}

/**
 * Draws the layers into RGBA pixels, the same way a browser paints the CSS. Layers are given top
 * first, like in `background-image`. `base` is an optional opaque colour underneath.
 */
export function rasterize(layers: GradientLayer[], w: number, h: number, base?: string): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const turn = Math.PI * 2;
  const [br, bg, bb] = base ? fromSpace(toSpace(base, 1, "srgb"), "srgb") : [0, 0, 0];
  const baseAlpha = base ? 1 : 0;
  // Painted bottom layer first.
  const plan = [...layers]
    .reverse()
    .filter((l) => l.stops.length > 0)
    .map((layer) => {
      const lut = buildLut(layer, w, h);
      const rad = (layer.angle * Math.PI) / 180;
      const [rx, ry] = radialRadii(layer, w, h);
      return { layer, lut, range: lut.end - lut.start, rad, dx: Math.sin(rad), dy: -Math.cos(rad), len: linearLength(layer.angle, w, h), rx, ry, cx: (layer.x / 100) * w, cy: (layer.y / 100) * h };
    });
  let p = 0;
  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    for (let x = 0; x < w; x++, p += 4) {
      const px = x + 0.5;
      let r = br;
      let g = bg;
      let b = bb;
      let a = baseAlpha;
      for (const s of plan) {
        let t: number;
        if (s.layer.type === "linear") t = ((px - w / 2) * s.dx + (py - h / 2) * s.dy) / s.len + 0.5;
        else if (s.layer.type === "radial") t = Math.hypot((px - s.cx) / s.rx, (py - s.cy) / s.ry);
        else {
          const angle = Math.atan2(px - s.cx, -(py - s.cy)) - s.rad;
          t = (((angle % turn) + turn) % turn) / turn;
        }
        let u = s.range > 1e-9 ? (t - s.lut.start) / s.range : t < s.lut.start ? 0 : 1;
        if (s.layer.repeating && s.range > 1e-9) u -= Math.floor(u);
        else u = u < 0 ? 0 : u > 1 ? 1 : u;
        const i = Math.round(u * (s.lut.size - 1)) * 4;
        const sa = s.lut.data[i + 3];
        if (sa <= 0) continue;
        const oa = sa + a * (1 - sa);
        r = (s.lut.data[i] * sa + r * a * (1 - sa)) / oa;
        g = (s.lut.data[i + 1] * sa + g * a * (1 - sa)) / oa;
        b = (s.lut.data[i + 2] * sa + b * a * (1 - sa)) / oa;
        a = oa;
      }
      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = a * 255;
    }
  }
  return out;
}

/** An SVG drawing of the layers, or null when a layer has no SVG equivalent (conic gradients). */
export function layersToSvg(layers: GradientLayer[], w: number, h: number, base?: string): string | null {
  if (layers.some((l) => l.type === "conic")) return null;
  const n = (v: number) => round(v, 3);
  const defs: string[] = [];
  const rects: string[] = [];
  if (base) rects.push(`  <rect width="${w}" height="${h}" fill="${base}"/>`);
  [...layers].reverse().forEach((layer, index) => {
    const { stops, fractions } = stopFractions(layer, w, h);
    if (stops.length === 0) return;
    const space = outputSpace(layer);
    // SVG blends in plain sRGB without premultiplying, so bake anything else into extra stops.
    const needsBake = space !== "srgb" || stops.some((s) => s.alpha !== stops[0].alpha);
    const withFractions = stops.map((s, i) => ({ ...s, pos: fractions[i] }));
    const baked = needsBake ? subdivide(withFractions, 20, space, layer.hue, (t) => t, 1e-6) : withFractions;
    // Only a repeating gradient is cut to its first and last stop. Otherwise the vector is the whole
    // gradient line, so the first colour still fills the part before a hard edge.
    const start = layer.repeating ? baked[0].pos : 0;
    const end = layer.repeating ? baked[baked.length - 1].pos : Math.max(1, baked[baked.length - 1].pos);
    const range = end - start || 1;
    const stopXml = baked
      .map((s) => `      <stop offset="${round((s.pos - start) / range, 4)}" stop-color="${s.color}"${s.alpha < 0.999 ? ` stop-opacity="${n(s.alpha)}"` : ""}/>`)
      .join("\n");
    const id = `g${index + 1}`;
    const spread = layer.repeating ? ` spreadMethod="repeat"` : "";
    if (layer.type === "linear") {
      const rad = (layer.angle * Math.PI) / 180;
      const len = linearLength(layer.angle, w, h);
      const point = (t: number) => [w / 2 + Math.sin(rad) * len * (t - 0.5), h / 2 - Math.cos(rad) * len * (t - 0.5)];
      const [x1, y1] = point(start);
      const [x2, y2] = point(end);
      defs.push(`    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${spread}>\n${stopXml}\n    </linearGradient>`);
    } else {
      const [rx, ry] = radialRadii(layer, w, h);
      const cx = (layer.x / 100) * w;
      const cy = (layer.y / 100) * h;
      const inner = start > 0 ? ` fr="${round(start, 6)}"` : "";
      defs.push(
        `    <radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${round(Math.max(end, 0.000001), 6)}"${inner} gradientTransform="translate(${n(cx)} ${n(cy)}) scale(${n(rx)} ${n(ry)})"${spread}>\n${stopXml}\n    </radialGradient>`,
      );
    }
    rects.push(`  <rect width="${w}" height="${h}" fill="url(#${id})"/>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <defs>\n${defs.join("\n")}\n  </defs>\n${rects.join("\n")}\n</svg>`;
}
