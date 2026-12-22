/** How readable text is on a gradient, judged on the colours that are really below it. */
import { contrastRatio, hexToRgb, luminance } from "./color";
import type { Veil } from "./finish";
import type { GradientLayer } from "./gradient";
import { painter } from "./raster";

/** A part of the picture, in per cent of its width and height. */
export type Area = { left: number; top: number; width: number; height: number };
export type Below = { count: number; /** Red, green and blue of each sample, 0 to 255. */ rgb: Float64Array };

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

export const WHOLE: Area = { left: 0, top: 0, width: 100, height: 100 };

/** Samples the colours in an area. Where the layers let light through, white paper shows. */
export function coloursBelow(layers: readonly GradientLayer[], base: string | undefined, w: number, h: number, area: Area = WHOLE, columns = 24, rows = 15): Below {
  const paint = painter(layers, w, h, base ?? "#ffffff");
  const rgb = new Float64Array(columns * rows * 3);
  const out = new Float64Array(4);
  let i = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i += 3) {
      // From edge to edge, so that the corners count too.
      const x = ((area.left + (area.width * column) / (columns - 1)) / 100) * w;
      const y = ((area.top + (area.height * row) / (rows - 1)) / 100) * h;
      paint(Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y)), out);
      rgb[i] = out[0];
      rgb[i + 1] = out[1];
      rgb[i + 2] = out[2];
    }
  }
  return { count: columns * rows, rgb };
}

/** The lowest contrast a text of this colour has anywhere on the samples. */
export function worstContrast(color: string, below: Below, veil?: Veil): number {
  const text = luminance(...hexToRgb(color));
  const [vr, vg, vb] = veil ? hexToRgb(veil.color) : [0, 0, 0];
  const a = veil?.alpha ?? 0;
  let worst = Infinity;
  for (let i = 0; i < below.count * 3; i += 3) {
    const light = luminance(below.rgb[i] * (1 - a) + vr * a, below.rgb[i + 1] * (1 - a) + vg * a, below.rgb[i + 2] * (1 - a) + vb * a);
    worst = Math.min(worst, contrastRatio(text, light));
  }
  return worst;
}

/** The colour of the list that stays readable longest. The first one wins a tie. */
export function mostReadable<T extends string>(colours: readonly T[], below: Below): { color: T; contrast: number } {
  let best = { color: colours[0], contrast: worstContrast(colours[0], below) };
  for (const color of colours.slice(1)) {
    const contrast = worstContrast(color, below);
    if (contrast > best.contrast) best = { color, contrast };
  }
  return best;
}

export const AA = 4.5;

/**
 * The thinnest veil that brings the text to the wanted contrast everywhere: black below light text, white below
 * dark text. In whole per cent, null when even a solid veil would not do.
 */
export function veilFor(color: string, below: Below, wanted = AA): Veil | null {
  const veil = luminance(...hexToRgb(color)) > 0.18 ? "#000000" : "#ffffff";
  for (let share = 0; share <= 100; share++) {
    const one = { color: veil, alpha: share / 100 };
    if (worstContrast(color, below, one) >= wanted) return one;
  }
  return null;
}

/** Rounded down, so that nobody reads "4.5" where 4.46 is too little. */
export const shownRatio = (contrast: number): string => (Math.floor(contrast * 10) / 10).toFixed(1);

/** The levels of WCAG 2. Large text is 24 px, or 18.7 px and bold. */
export const levelOf = (contrast: number): "AAA" | "AA" | "AA large" | "Fail" => (contrast >= 7 ? "AAA" : contrast >= AA ? "AA" : contrast >= 3 ? "AA large" : "Fail");
