/** Works out the colour at any point the way a browser paints the CSS, and turns it into pixels. */
import { fromSpace, hexToRgb, mixSpace, toSpace } from "./color";
import type { Veil } from "./finish";
import { type GradientLayer, linearLength, makeLayer, makeStop, outputSpace, radialRadii, stopFractions } from "./gradient";

/** Writes red, green, blue (0 to 255, multiplied by alpha) and alpha (0 to 1) of one point into `out`. */
export type Painter = (x: number, y: number, out: Float64Array) => void;

/** The part between two stops. Its colours are worked out once, so a pixel only has to look between two of them. */
type Stretch = { from: number; to: number; steps: number; colours: Float32Array };

const FINE = 256;
const PIECES = 512;

function multiplied(v: readonly number[]): [number, number, number, number] {
  return [v[0] * v[3], v[1] * v[3], v[2] * v[3], v[3]];
}

function prepare(layer: GradientLayer, w: number, h: number) {
  const { stops, fractions } = stopFractions(layer, w, h);
  const space = outputSpace(layer);
  const ends = stops.map((stop) => toSpace(stop.color, stop.alpha, space));
  const start = fractions[0];
  const end = fractions[fractions.length - 1];
  const range = end - start;
  const stretches: Stretch[] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    // Two stops at the same place make a hard edge, which no in-between colour may soften.
    if (fractions[i + 1] - fractions[i] <= 1e-9) continue;
    // Multiplied by alpha, sRGB runs in a straight line. The other spaces are bent and need more points.
    const steps = space === "srgb" ? 1 : FINE;
    const colours = new Float32Array((steps + 1) * 4);
    for (let k = 0; k <= steps; k++) colours.set(multiplied(fromSpace(mixSpace(ends[i], ends[i + 1], k / steps, space, layer.hue), space)), k * 4);
    stretches.push({ from: fractions[i], to: fractions[i + 1], steps, colours });
  }
  // For each small piece of the range, the first stretch that can reach into it.
  const index = new Uint16Array(PIECES);
  for (let piece = 0, at = 0; piece < PIECES; piece++) {
    while (at < stretches.length - 1 && start + (range * piece) / PIECES >= stretches[at].to) at++;
    index[piece] = at;
  }
  const rad = (layer.angle * Math.PI) / 180;
  const [rx, ry] = radialRadii(layer, w, h);
  return {
    type: layer.type,
    repeating: layer.repeating && range > 1e-9,
    start,
    end,
    range,
    stretches,
    index,
    first: Float32Array.from(multiplied(fromSpace(ends[0], space))),
    last: Float32Array.from(multiplied(fromSpace(ends[ends.length - 1], space))),
    dx: Math.sin(rad),
    dy: -Math.cos(rad),
    length: linearLength(layer.angle, w, h),
    turned: rad,
    rx,
    ry,
    cx: (layer.x / 100) * w,
    cy: (layer.y / 100) * h,
  };
}

/** The layers as they are seen: with the veil on top, if there is one. */
export const veiled = (layers: readonly GradientLayer[], { color, alpha }: Veil): GradientLayer[] => [...(alpha > 0 ? [makeLayer({ id: "veil", stops: [makeStop(color, 0, alpha), makeStop(color, 100, alpha)] })] : []), ...layers];

const TURN = Math.PI * 2;

/** Layers are given top first, as in `background-image`. `base` is an optional solid colour below them. */
export function painter(layers: readonly GradientLayer[], w: number, h: number, base?: string): Painter {
  const plans = [...layers].reverse().filter((layer) => layer.stops.length > 0).map((layer) => prepare(layer, w, h));
  const [baseR, baseG, baseB] = base ? hexToRgb(base) : [0, 0, 0];
  const middleX = w / 2;
  const middleY = h / 2;
  return (x, y, out) => {
    let r = baseR;
    let g = baseG;
    let b = baseB;
    let a = base ? 1 : 0;
    for (const plan of plans) {
      let t: number;
      if (plan.type === "linear") t = ((x - middleX) * plan.dx + (y - middleY) * plan.dy) / plan.length + 0.5;
      else if (plan.type === "radial") {
        const u = (x - plan.cx) / plan.rx;
        const v = (y - plan.cy) / plan.ry;
        t = Math.sqrt(u * u + v * v);
      } else {
        const angle = Math.atan2(x - plan.cx, plan.cy - y) - plan.turned;
        t = angle / TURN;
        t -= Math.floor(t);
      }
      if (plan.repeating) {
        const u = (t - plan.start) / plan.range;
        t = plan.start + (u - Math.floor(u)) * plan.range;
      }
      let colours: Float32Array;
      let at = 0;
      let mix = 0;
      if (t < plan.start) colours = plan.first;
      else if (t >= plan.end || plan.stretches.length === 0) colours = plan.last;
      else {
        let n = plan.index[Math.min(PIECES - 1, Math.floor(((t - plan.start) / plan.range) * PIECES))];
        while (n < plan.stretches.length - 1 && t >= plan.stretches[n].to) n++;
        const stretch = plan.stretches[n];
        const f = Math.max(0, Math.min(1, (t - stretch.from) / (stretch.to - stretch.from))) * stretch.steps;
        const i = Math.min(stretch.steps - 1, Math.floor(f));
        colours = stretch.colours;
        at = i * 4;
        mix = f - i;
      }
      const next = mix > 0 ? at + 4 : at;
      const alpha = colours[at + 3] + (colours[next + 3] - colours[at + 3]) * mix;
      const rest = 1 - alpha;
      r = colours[at] + (colours[next] - colours[at]) * mix + r * rest;
      g = colours[at + 1] + (colours[next + 1] - colours[at + 1]) * mix + g * rest;
      b = colours[at + 2] + (colours[next + 2] - colours[at + 2]) * mix + b * rest;
      a = alpha + a * rest;
    }
    out[0] = r;
    out[1] = g;
    out[2] = b;
    out[3] = a;
  };
}

/**
 * An even pattern between 0 and 1 (Jimenez, "interleaved gradient noise"). Neighbours differ a lot, so no spots
 * show, and the same picture always comes out the same.
 */
const pattern = (x: number, y: number): number => {
  const v = 0.06711056 * x + 0.00583715 * y;
  const w = 52.9829189 * (v - Math.floor(v));
  return w - Math.floor(w);
};

/**
 * Draws the rows `from` to `to` as RGBA. With `dither` each value is rounded up or down in proportion to what
 * would be lost, by less than one step of 256: faint gradients then have no stripes, and flat colours stay exact.
 */
export function paintRows(paint: Painter, width: number, from: number, to: number, dither: boolean): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * (to - from) * 4);
  const point = new Float64Array(4);
  let p = 0;
  for (let y = from; y < to; y++) {
    for (let x = 0; x < width; x++, p += 4) {
      paint(x + 0.5, y + 0.5, point);
      const a = point[3];
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) {
        const value = a < 1 ? point[c] / a : point[c];
        pixels[p + c] = dither ? value + (pattern(x + 5.588238 * c, y) - 0.5) * 0.999 : value;
      }
      const alpha = a * 255;
      pixels[p + 3] = dither && a < 1 ? alpha + (pattern(x + 17.3, y + 9.1) - 0.5) * 0.999 : alpha;
    }
  }
  return pixels;
}

export function rasterize(layers: readonly GradientLayer[], w: number, h: number, base?: string, dither = false): Uint8ClampedArray<ArrayBuffer> {
  return paintRows(painter(layers, w, h, base), w, 0, h, dither);
}
