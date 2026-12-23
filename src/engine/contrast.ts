/** How readable text is on a gradient, judged on the colours that are really below it. */
import { contrastRatio, hexToRgb, luminance } from "./color";
import type { Veil } from "./finish";
import { type GradientLayer, sortedStops, unitOf } from "./gradient";
import { painter } from "./raster";

/** A part of the picture, in per cent of its width and height. */
export type Area = { left: number; top: number; width: number; height: number };
/** Layers, and the solid colour below them if there is one. */
export type Light = { layers: readonly GradientLayer[]; base?: string };
export type Below = { count: number; /** Red, green and blue of each sample, 0 to 255. */ rgb: Float64Array };
/** A text colour. Without `alpha` it is solid. */
export type Ink = { color: string; alpha?: number };

export const WHOLE: Area = { left: 0, top: 0, width: 100, height: 100 };

/** Several looks at the same place, for example at different moments of a movement. */
export function joined(list: readonly Below[]): Below {
  const rgb = new Float64Array(list.reduce((sum, one) => sum + one.count * 3, 0));
  let count = 0;
  for (const one of list) {
    rgb.set(one.rgb.subarray(0, one.count * 3), count * 3);
    count += one.count;
  }
  return { count, rgb };
}

type Spot = { x: number; y: number; light: number };
type Look = Below & { lightest: Spot; darkest: Spot };

const PLACES = 4096;
/** From how many of the lightest and of the darkest places the search goes on. */
const STARTS = 2;
/** The directions of a compass, for the search around a place. */
const AROUND = Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

/** Whether a layer has lines that are thin enough to fall between two places that were looked at. */
const thin = (layer: GradientLayer): boolean => layer.repeating || unitOf(layer) === "px" || sortedStops(layer).some((stop, i, all) => i > 0 && stop.pos - all[i - 1].pos < 3);

/**
 * Looks at an area in many places, and then goes on from the lightest and from the darkest ones until nothing
 * lighter or darker can be found: a single line of pixels decides whether a word can be read. No two places share
 * a row or a column, or a pattern of thin lines could fall between them all.
 */
function look({ layers, base }: Light, w: number, h: number, area: Area, places: number, from: readonly Spot[] = []): Look {
  // Where the layers let light through, white paper shows.
  const paint = painter(layers, w, h, base ?? "#ffffff");
  const inside = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
  const [left, right] = [inside((area.left / 100) * w, 0, w), inside(((area.left + area.width) / 100) * w, 0, w)];
  const [top, bottom] = [inside((area.top / 100) * h, 0, h), inside(((area.top + area.height) / 100) * h, 0, h)];
  const [wide, high] = [right - left, bottom - top];
  const out = new Float64Array(4);
  const lightAt = (x: number, y: number) => {
    paint(x, y, out);
    return luminance(out[0], out[1], out[2]);
  };
  const rgb = new Float64Array((places + 4 + from.length + STARTS * 2) * 3);
  let count = 0;
  const keep = () => {
    rgb.set([out[0], out[1], out[2]], count * 3);
    count++;
  };
  // The best places in both directions, the very best one first.
  const [light, dark]: [Spot[], Spot[]] = [[], []];
  const enter = (list: Spot[], sign: 1 | -1, x: number, y: number, value: number) => {
    if (list.length === STARTS && sign * (value - list[STARTS - 1].light) <= 0) return;
    let at = list.length;
    while (at > 0 && sign * (value - list[at - 1].light) > 0) at--;
    list.splice(at, 0, { x, y, light: value });
    if (list.length > STARTS) list.pop();
  };
  const see = (x: number, y: number) => {
    const value = lightAt(x, y);
    keep();
    enter(light, 1, x, y, value);
    enter(dark, -1, x, y, value);
  };
  for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom], ...from.map((one) => [inside(one.x, left, right), inside(one.y, top, bottom)])]) see(x, y);
  for (let i = 0; i < places; i++) see(left + wide * ((0.5 + i * 0.7548776662466927) % 1), top + high * ((0.5 + i * 0.5698402909980532) % 1));

  // Along its own lines a layer keeps its colour, so the others can be tried one by one.
  const ways: [number, number][] = layers.some(thin)
    ? [
        [1, 0],
        [0, 1],
        ...layers.filter((layer) => layer.type === "linear" && layer.angle % 90).map(({ angle }): [number, number] => [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]),
      ]
    : [];
  const search = (start: Spot, sign: 1 | -1): Spot => {
    let best = start;
    const attempt = (x: number, y: number) => {
      if (x < left || x > right || y < top || y > bottom) return;
      const value = lightAt(x, y);
      if (sign * (value - best.light) > 1e-9) best = { x, y, light: value };
    };
    for (let round = 0; round < 3 && ways.length; round++) {
      const before = best;
      for (const [dx, dy] of ways) {
        const { x, y } = best;
        // How far this line runs inside the area, to both sides.
        const ends = [
          [dx, left - x, right - x],
          [dy, top - y, bottom - y],
        ].flatMap(([by, least, most]) => (Math.abs(by) < 1e-9 ? [] : [[Math.min(least / by, most / by), Math.max(least / by, most / by)]]));
        const until = Math.min(...ends.map((end) => end[1]));
        for (let by = Math.max(...ends.map((end) => end[0])); by <= until; by += 0.75) attempt(x + dx * by, y + dy * by);
      }
      if (best === before) break;
    }
    for (let step = Math.max(2, Math.max(wide, high) / 32); step > 0.3; step /= 2) {
      for (let moves = 0; moves < 10; moves++) {
        const before = best;
        for (const [dx, dy] of AROUND) attempt(inside(before.x + step * dx, left, right), inside(before.y + step * dy, top, bottom));
        if (best === before) break;
      }
    }
    lightAt(best.x, best.y);
    keep();
    return best;
  };
  const most = (starts: readonly Spot[], sign: 1 | -1) => starts.map((start) => search(start, sign)).reduce((a, b) => (sign * (b.light - a.light) > 0 ? b : a));
  const [lightest, darkest] = [most(light, 1), most(dark, -1)];
  return { count, rgb, lightest, darkest };
}

/** The colours in an area. */
export const coloursBelow = (light: Light, w: number, h: number, area: Area = WHOLE, places = PLACES): Below => look(light, w, h, area, places);

const MOMENTS = 13;

/** The colours in an area over a whole movement: at many moments, and closer around the lightest and the darkest one. */
export function coloursWhile(lightAt: (moment: number) => Light, w: number, h: number, area: Area = WHOLE, places = PLACES / 4): Below {
  const looks = Array.from({ length: MOMENTS }, (_, i) => ({ at: i / (MOMENTS - 1), ...look(lightAt(i / (MOMENTS - 1)), w, h, area, places) }));
  for (const [end, sign] of [["lightest", 1], ["darkest", -1]] as const) {
    let best = looks.reduce((a, b) => (sign * (b[end].light - a[end].light) > 0 ? b : a));
    for (let step = 0.5 / (MOMENTS - 1); step > 0.004; step /= 2) {
      for (const at of [best.at - step, best.at + step]) {
        if (at <= 0 || at >= 1) continue;
        const next = { at, ...look(lightAt(at), w, h, area, 0, [best[end]]) };
        looks.push(next);
        if (sign * (next[end].light - best[end].light) > 0) best = next;
      }
    }
  }
  return joined(looks);
}

/**
 * How many steps of 255 the colours on a screen can lie beside the exact ones: a browser rounds after every
 * see-through layer. Measured on pictures with up to seven of them. Figures of WCAG are worked out from the exact
 * colours, so this is only for a sentence about what is on the screen.
 */
export const strayOf = (layers: number): number => (layers > 0 ? Math.min(3, (layers + 1) / 2) : 0);

/**
 * The lowest contrast a text of this colour has anywhere on the samples. A see-through text mixes with what lies below
 * it. With `stray` every colour may be that many steps of 255 closer to the text.
 */
export function worstContrast({ color, alpha = 1 }: Ink, { count, rgb }: Below, veil?: Veil, stray = 0): number {
  const text = hexToRgb(color);
  const over = veil && veil.alpha > 0 ? hexToRgb(veil.color) : [0, 0, 0];
  const share = veil?.alpha ?? 0;
  const solid = luminance(...text);
  let worst = Infinity;
  for (let i = 0; i < count * 3; i += 3) {
    let r = rgb[i] * (1 - share) + over[0] * share;
    let g = rgb[i + 1] * (1 - share) + over[1] * share;
    let b = rgb[i + 2] * (1 - share) + over[2] * share;
    if (stray) {
      const by = luminance(r, g, b) > solid ? -stray : stray;
      [r, g, b] = [r + by, g + by, b + by].map((v) => Math.min(255, Math.max(0, v)));
    }
    const ink = alpha >= 1 ? solid : luminance(r + (text[0] - r) * alpha, g + (text[1] - g) * alpha, b + (text[2] - b) * alpha);
    const contrast = contrastRatio(ink, luminance(r, g, b));
    if (contrast < worst) worst = contrast;
  }
  return worst;
}

/** The colour of the list that stays readable longest, below the veil if there is one. The first one wins a tie. */
export function mostReadable<T extends string>(colours: readonly T[], below: Below, veil?: Veil, stray = 0): { color: T; contrast: number } {
  let best = { color: colours[0], contrast: worstContrast({ color: colours[0] }, below, veil, stray) };
  for (const color of colours.slice(1)) {
    const contrast = worstContrast({ color }, below, veil, stray);
    if (contrast > best.contrast) best = { color, contrast };
  }
  return best;
}

export const AA = 4.5;

/**
 * The thinnest veil that brings the text to the wanted contrast everywhere: black below light text, white below
 * dark text. In whole per cent, null when even a solid veil would not do.
 */
export function veilFor(ink: Ink, below: Below, wanted = AA): Veil | null {
  const color = luminance(...hexToRgb(ink.color)) > 0.18 ? "#000000" : "#ffffff";
  // Some of the samples rule most veils out quickly. Only what passes there is tried on all of them.
  const some: Below = { count: 0, rgb: new Float64Array(Math.ceil(below.count / 16) * 3) };
  for (let i = 0; i < below.count; i += 16) some.rgb.set(below.rgb.subarray(i * 3, i * 3 + 3), some.count++ * 3);
  for (let share = 0; share <= 100; share++) {
    const veil = { color, alpha: share / 100 };
    if (worstContrast(ink, some, veil) >= wanted && worstContrast(ink, below, veil) >= wanted) return veil;
  }
  return null;
}

/** Rounded down, so that nobody reads "4.5" where 4.46 is too little. */
export const shownRatio = (contrast: number): string => (Math.floor(contrast * 10) / 10).toFixed(1);

/** The levels of WCAG 2. Large text is 24 px, or 18.7 px and bold. */
export const levelOf = (contrast: number): "AAA" | "AA" | "AA large" | "Fail" => (contrast >= 7 ? "AAA" : contrast >= AA ? "AA" : contrast >= 3 ? "AA large" : "Fail");
