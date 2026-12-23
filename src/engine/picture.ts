/** Reads a gradient or a mesh out of the pixels of a picture. */
import { hexToRgb, oklabToRgb, rgbToHex, rgbToOklab } from "./color";
import { type MeshDesign, makeBlob, makeMesh } from "./designs";
import { type GradientDesign, type GradientStop, linearLength, makeGradient, makeLayer, makeStop } from "./gradient";

/** RGBA, row by row. A few thousand pixels are plenty: gradients live in the large shapes. */
export type Pixels = { width: number; height: number; data: ArrayLike<number> };

export type StopCount = "auto" | 3 | 4 | 5;
export type GradientReading = {
  design: GradientDesign;
  angle: number;
  /** The share of all colour differences in the picture that the gradient reproduces as it is offered, 0 to 1. */
  match: number;
};
export type MeshReading = { design: MeshDesign; match: number };

type Triple = [number, number, number];
type Points = { count: number; x: Float64Array; y: Float64Array; weight: Float64Array; lab: Float64Array; total: number; mean: Triple; spread: number };

/**
 * An average of many colours is duller than each of them. This gives it back the strength they have on average,
 * within reason: a mixture of all hues has none, and should not get one.
 */
function strengthened([L, a, b]: Triple, strength: number): Triple {
  const own = Math.hypot(a, b);
  const factor = own > 0.004 ? Math.min(1.7, Math.max(1, strength / own)) : 1;
  return [L, a * factor, b * factor];
}

const BINS = 48;

/** In a picture of a few pixels each one would be a slice of its own at any angle, so its pixels are drawn larger. */
function enlarged(pixels: Pixels): Pixels {
  const { width, height, data } = pixels;
  const by = Math.ceil(BINS / Math.max(width, height));
  if (by < 2) return pixels;
  const large = new Uint8ClampedArray(width * by * height * by * 4);
  for (let y = 0; y < height * by; y++) {
    for (let x = 0; x < width * by; x++) for (let c = 0; c < 4; c++) large[(y * width * by + x) * 4 + c] = data[(Math.floor(y / by) * width + Math.floor(x / by)) * 4 + c];
  }
  return { width: width * by, height: height * by, data: large };
}

/** The visible pixels in OKLab, where equal distances look equally different. */
function pointsOf({ width, height, data }: Pixels): Points | null {
  const size = width * height;
  const x = new Float64Array(size);
  const y = new Float64Array(size);
  const weight = new Float64Array(size);
  const lab = new Float64Array(size * 3);
  const mean: Triple = [0, 0, 0];
  let count = 0;
  let total = 0;
  for (let i = 0; i < size; i++) {
    const alpha = data[i * 4 + 3] / 255;
    if (alpha < 0.05) continue;
    const colour = rgbToOklab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    x[count] = (i % width) + 0.5;
    y[count] = Math.floor(i / width) + 0.5;
    // The eye goes to colour: a band of pink says more about a picture than the same amount of grey.
    const w = alpha * (0.4 + Math.min(1, Math.hypot(colour[1], colour[2]) / 0.12));
    weight[count] = w;
    lab.set(colour, count * 3);
    for (let c = 0; c < 3; c++) mean[c] += colour[c] * w;
    total += w;
    count++;
  }
  if (!count) return null;
  for (let c = 0; c < 3; c++) mean[c] /= total;
  let spread = 0;
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) spread += weight[i] * (lab[i * 3 + c] - mean[c]) ** 2;
  return { count, x, y, weight, lab, total, mean, spread };
}

/** The part of the picture that holds something, with the places of its pixels counted from there. */
function cropped(points: Points): { points: Points; width: number; height: number } {
  let [left, top, right, bottom] = [Infinity, Infinity, 0, 0];
  for (let i = 0; i < points.count; i++) {
    left = Math.min(left, points.x[i] - 0.5);
    top = Math.min(top, points.y[i] - 0.5);
    right = Math.max(right, points.x[i] + 0.5);
    bottom = Math.max(bottom, points.y[i] + 0.5);
  }
  return { points: { ...points, x: points.x.map((x) => x - left), y: points.y.map((y) => y - top) }, width: right - left, height: bottom - top };
}

type Profile = {
  weight: Float64Array;
  lab: Float64Array;
  /** How colourful the pixels of a slice are on average. */
  strength: Float64Array;
  /** The part of the spread that lies across the line and is lost. */
  lost: number;
};

/** How far along a gradient line at this angle each pixel lies, 0 to 1. */
function along(points: Points, angle: number, width: number, height: number): (i: number) => number {
  const rad = (angle * Math.PI) / 180;
  const [dx, dy, length] = [Math.sin(rad), -Math.cos(rad), linearLength(angle, width, height)];
  return (i) => ((points.x[i] - width / 2) * dx + (points.y[i] - height / 2) * dy) / length + 0.5;
}

/** Sorts the pixels into slices across a gradient line at this angle and averages each slice. */
function profile(points: Points, angle: number, width: number, height: number): Profile {
  const at = along(points, angle, width, height);
  const weight = new Float64Array(BINS);
  const lab = new Float64Array(BINS * 3);
  const strength = new Float64Array(BINS);
  let squares = 0;
  for (let i = 0; i < points.count; i++) {
    const bin = Math.max(0, Math.min(BINS - 1, Math.floor(at(i) * BINS)));
    const w = points.weight[i];
    weight[bin] += w;
    strength[bin] += w * Math.hypot(points.lab[i * 3 + 1], points.lab[i * 3 + 2]);
    for (let c = 0; c < 3; c++) {
      const v = points.lab[i * 3 + c];
      lab[bin * 3 + c] += w * v;
      squares += w * v * v;
    }
  }
  for (let bin = 0; bin < BINS; bin++) {
    if (!weight[bin]) continue;
    strength[bin] /= weight[bin];
    for (let c = 0; c < 3; c++) {
      lab[bin * 3 + c] /= weight[bin];
      squares -= weight[bin] * lab[bin * 3 + c] ** 2;
    }
  }
  return { weight, lab, strength, lost: Math.max(0, squares) };
}

/** Where a picture has nothing to see, a slice takes the colours of its neighbours, with next to no weight. */
function bridged(slices: Profile, total: number): Profile {
  const weight = slices.weight.slice();
  const lab = slices.lab.slice();
  const strength = slices.strength.slice();
  const filled = [...weight].flatMap((w, bin) => (w ? [bin] : []));
  for (let bin = 0; bin < BINS; bin++) {
    if (weight[bin]) continue;
    const after = filled.find((one) => one > bin) ?? filled[filled.length - 1];
    const before = filled.findLast((one) => one < bin) ?? after;
    const t = after > before ? (bin - before) / (after - before) : 0;
    for (let c = 0; c < 3; c++) lab[bin * 3 + c] = lab[before * 3 + c] * (1 - t) + lab[after * 3 + c] * t;
    strength[bin] = strength[before] * (1 - t) + strength[after] * t;
    weight[bin] = (total / BINS) * 1e-6;
  }
  return { ...slices, weight, lab, strength };
}

/** Solves a small system of equations with one right side per colour channel. */
function solve(matrix: number[][], right: Triple[]): Triple[] {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const b = right.map((row): Triple => [...row]);
  for (let column = 0; column < n; column++) {
    let best = column;
    for (let row = column + 1; row < n; row++) if (Math.abs(a[row][column]) > Math.abs(a[best][column])) best = row;
    [a[column], a[best]] = [a[best], a[column]];
    [b[column], b[best]] = [b[best], b[column]];
    const pivot = a[column][column];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = a[row][column] / pivot;
      if (!factor) continue;
      for (let k = column; k < n; k++) a[row][k] -= factor * a[column][k];
      for (let c = 0; c < 3; c++) b[row][c] -= factor * b[column][c];
    }
  }
  return b.map((row, i): Triple => (Math.abs(a[i][i]) < 1e-12 ? [0, 0, 0] : [row[0] / a[i][i], row[1] / a[i][i], row[2] / a[i][i]]));
}

type Fit = { knots: number[]; colours: Triple[]; error: number };

/** The best places for `count` stops: tries every combination of slices, but remembers partial results. */
function placeKnots({ weight, lab }: Profile, first: number, last: number, count: number): number[] {
  const cost = (from: number, to: number) => {
    let sum = 0;
    for (let bin = from + 1; bin < to; bin++) {
      const t = (bin - from) / (to - from);
      for (let c = 0; c < 3; c++) sum += weight[bin] * (lab[bin * 3 + c] - lab[from * 3 + c] * (1 - t) - lab[to * 3 + c] * t) ** 2;
    }
    return sum;
  };
  const size = last - first + 1;
  const costs = Array.from({ length: size }, (_, from) => Array.from({ length: size }, (_, to) => (to > from ? cost(first + from, first + to) : Infinity)));
  let sums = costs[0].slice();
  const back: number[][] = [];
  for (let segment = 2; segment < count; segment++) {
    const next = new Array<number>(size).fill(Infinity);
    const from = new Array<number>(size).fill(0);
    for (let to = segment; to < size; to++) {
      for (let middle = segment - 1; middle < to; middle++) {
        const sum = sums[middle] + costs[middle][to];
        if (sum < next[to]) {
          next[to] = sum;
          from[to] = middle;
        }
      }
    }
    back.push(from);
    sums = next;
  }
  const knots = [size - 1];
  for (const from of back.reverse()) knots.unshift(from[knots[0]]);
  return [first, ...knots.map((knot) => first + knot)];
}

/** With the places fixed, the colours that miss the slices by the least. */
function fit(slices: Profile, first: number, last: number, count: number): Fit {
  const knots = placeKnots(slices, first, last, count);
  const n = knots.length;
  const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const right = Array.from({ length: n }, (): Triple => [0, 0, 0]);
  const share = (bin: number): [number, number] => {
    let s = 0;
    while (s < n - 2 && bin > knots[s + 1]) s++;
    return [s, (bin - knots[s]) / (knots[s + 1] - knots[s])];
  };
  for (let bin = first; bin <= last; bin++) {
    const w = slices.weight[bin];
    if (!w) continue;
    const [s, t] = share(bin);
    matrix[s][s] += w * (1 - t) ** 2;
    matrix[s + 1][s + 1] += w * t * t;
    matrix[s][s + 1] += w * t * (1 - t);
    matrix[s + 1][s] += w * t * (1 - t);
    for (let c = 0; c < 3; c++) {
      right[s][c] += w * (1 - t) * slices.lab[bin * 3 + c];
      right[s + 1][c] += w * t * slices.lab[bin * 3 + c];
    }
  }
  const colours = solve(matrix, right);
  let error = 0;
  for (let bin = first; bin <= last; bin++) {
    const [s, t] = share(bin);
    for (let c = 0; c < 3; c++) error += slices.weight[bin] * (slices.lab[bin * 3 + c] - colours[s][c] * (1 - t) - colours[s + 1][c] * t) ** 2;
  }
  return { knots, colours, error };
}

/** The way people read a picture: from the top or from the left. */
const forwards = (angle: number) => (angle > 45 && angle <= 225 ? angle : (angle + 180) % 360);

/**
 * The linear gradient that is closest to the picture: first the direction in which the colours change most
 * consistently, then the stops along it. Null when nothing of the picture can be seen.
 */
export function readGradient(pixels: Pixels, count: StopCount = "auto"): GradientReading | null {
  const seen = pointsOf(enlarged(pixels));
  if (!seen) return null;
  const { points, width, height } = cropped(seen);
  const design = (angle: number, stops: GradientStop[]) => makeGradient([makeLayer({ type: "linear", angle, space: "oklab", stops })]);
  if (points.spread < 1e-6 * points.total) {
    // In a picture of one colour every place is as good as any other.
    const color = rgbToHex(...oklabToRgb(...points.mean));
    const last = count === "auto" ? 2 : count - 1;
    return { design: design(180, Array.from({ length: last + 1 }, (_, i) => makeStop(color, Math.round((i / last) * 100)))), angle: 180, match: 1 };
  }
  let best = { angle: 180, slices: profile(points, 180, width, height) };
  const look = (angle: number, least: number) => {
    const slices = profile(points, angle, width, height);
    // Only a clear win counts, so that an even picture keeps the plain direction.
    if (slices.lost < best.slices.lost * 0.998 - least) best = { angle, slices };
  };
  for (const angle of [90, 135, 45, 15, 30, 60, 75, 105, 120, 150, 165]) look(angle, points.spread * 0.001);
  const coarse = best.angle;
  for (let step = -10; step <= 10; step += 2) if (step) look((coarse + step + 360) % 360, points.spread * 1e-6);
  const angle = forwards(best.angle);
  const found = profile(points, angle, width, height);
  const slices = bridged(found, points.total);
  const filled = [...found.weight].flatMap((w, bin) => (w > points.total / BINS / 50 ? [bin] : []));
  // Five stops need five slices.
  const first = Math.min(filled[0], BINS - 5);
  const last = Math.max(first + 4, filled[filled.length - 1]);
  const error = (one: Fit) => (slices.lost + one.error) / points.spread;
  let chosen = fit(slices, first, last, count === "auto" ? 3 : count);
  if (count === "auto") {
    // One stop more has to be worth it.
    for (const more of [4, 5]) {
      const next = fit(slices, first, last, more);
      if (error(chosen) - error(next) < 0.015) break;
      chosen = next;
    }
  }
  const stops = chosen.knots.map((knot, i) => makeStop(rgbToHex(...oklabToRgb(...strengthened(chosen.colours[i], slices.strength[knot]))), Math.round(((knot - first) / (last - first)) * 100)));

  // How far off the gradient is that comes out of it: whole places, and colours as strong as they are offered.
  const colours = stops.map((stop) => rgbToOklab(...hexToRgb(stop.color)));
  const at = along(points, angle, width, height);
  let off = 0;
  for (let i = 0; i < points.count; i++) {
    const place = Math.max(0, Math.min(100, ((at(i) * BINS - 0.5 - first) / (last - first)) * 100));
    let s = 0;
    while (s < stops.length - 2 && place > stops[s + 1].pos) s++;
    const t = (place - stops[s].pos) / (stops[s + 1].pos - stops[s].pos);
    for (let c = 0; c < 3; c++) off += points.weight[i] * (points.lab[i * 3 + c] - colours[s][c] * (1 - t) - colours[s + 1][c] * t) ** 2;
  }
  return { design: design(angle, stops), angle, match: Math.max(0, 1 - off / points.spread) };
}

type Lamp = { x: number; y: number; size: number; colour: Triple };

/**
 * A mesh that looks like the picture from far away. Lamps are set one after the other, each where it takes away
 * most of what is still wrong. Then every lamp is tried in the places around it while the others stay. For a given
 * place and size the best colour follows from a formula, because a layer mixes with those below in a straight line.
 */
export function readMesh(pixels: Pixels, lamps = 7): MeshReading | null {
  const points = pointsOf(pixels);
  if (!points) return null;
  const { width, height } = pixels;
  const { count, weight } = points;
  // CSS blends these layers in sRGB, so the sums are done there too.
  const wanted = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) wanted.set(oklabToRgb(points.lab[i * 3], points.lab[i * 3 + 1], points.lab[i * 3 + 2]), i * 3);
  const px = points.x.map((x) => (x / width) * 100);
  const py = points.y.map((y) => (y / height) * 100);

  /** How much of a lamp arrives at each pixel: all of it in its centre, nothing where it ends. */
  const shine = (x: number, y: number, size: number, out: Float64Array) => {
    const rx = Math.max(x, 100 - x) * Math.SQRT2 * (size / 100);
    const ry = Math.max(y, 100 - y) * Math.SQRT2 * (size / 100);
    for (let i = 0; i < count; i++) {
      const u = (px[i] - x) / rx;
      const v = (py[i] - y) / ry;
      out[i] = Math.max(0, 1 - Math.sqrt(u * u + v * v));
    }
  };
  const ground: Triple = [0, 0, 0];
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) ground[c] += (weight[i] * wanted[i * 3 + c]) / points.total;

  const above = { light: new Float64Array(count * 3), through: new Float64Array(count) };
  const below = new Float64Array(count * 3);
  const alpha = new Float64Array(count);

  /** Splits the stack at one lamp: what lies over it, how much gets through there, and what lies below. */
  const around = (stack: readonly Lamp[], at: number) => {
    above.light.fill(0);
    above.through.fill(1);
    for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) below[i * 3 + c] = ground[c];
    for (let n = stack.length - 1; n > at; n--) {
      shine(stack[n].x, stack[n].y, stack[n].size, alpha);
      for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) below[i * 3 + c] += alpha[i] * (stack[n].colour[c] - below[i * 3 + c]);
    }
    for (let n = 0; n < at; n++) {
      shine(stack[n].x, stack[n].y, stack[n].size, alpha);
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) above.light[i * 3 + c] += above.through[i] * alpha[i] * stack[n].colour[c];
        above.through[i] *= 1 - alpha[i];
      }
    }
  };
  /** The best colour for a lamp here, and how much is wrong with it. */
  const attempt = (x: number, y: number, size: number): { lamp: Lamp; error: number } => {
    shine(x, y, size, alpha);
    const colour: Triple = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      let up = 0;
      let down = 1e-9;
      for (let i = 0; i < count; i++) {
        const part = above.through[i] * alpha[i];
        if (!part) continue;
        const open = wanted[i * 3 + c] - above.light[i * 3 + c] - above.through[i] * (1 - alpha[i]) * below[i * 3 + c];
        up += weight[i] * part * open;
        down += weight[i] * part * part;
      }
      colour[c] = Math.max(0, Math.min(255, up / down));
    }
    let error = 0;
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < 3; c++) {
        const seen = above.light[i * 3 + c] + above.through[i] * (alpha[i] * colour[c] + (1 - alpha[i]) * below[i * 3 + c]);
        error += weight[i] * (seen - wanted[i * 3 + c]) ** 2;
      }
    }
    return { lamp: { x, y, size, colour }, error };
  };

  const stack: Lamp[] = [];
  let error = Infinity;
  const place = (at: number, tries: Iterable<[number, number, number]>) => {
    let best: Lamp | null = null;
    let least = Infinity;
    for (const [x, y, size] of tries) {
      const one = attempt(x, y, size);
      if (one.error < least) {
        least = one.error;
        best = one.lamp;
      }
    }
    if (best) stack[at] = best;
    error = least;
  };
  function* everywhere(): Generator<[number, number, number]> {
    for (const size of [40, 55, 72]) for (let y = 5; y <= 95; y += 15) for (let x = 5; x <= 95; x += 15) yield [x, y, size];
  }
  function* nearby({ x, y, size }: Lamp, step: number): Generator<[number, number, number]> {
    for (const ds of [0, -step, step]) for (const dy of [0, -step, step]) for (const dx of [0, -step, step]) {
      yield [Math.max(0, Math.min(100, x + dx)), Math.max(0, Math.min(100, y + dy)), Math.max(25, Math.min(95, size + ds))];
    }
  }
  for (let n = 0; n < lamps; n++) {
    // The new one goes on top: nothing above it, everything so far below.
    stack.unshift({ x: 0, y: 0, size: 25, colour: ground });
    around(stack, 0);
    place(0, everywhere());
  }
  for (const step of [8, 4, 2]) {
    for (let at = 0; at < stack.length; at++) {
      around(stack, at);
      place(at, nearby(stack[at], step));
    }
  }
  let spread = 0;
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) spread += weight[i] * (wanted[i * 3 + c] - ground[c]) ** 2;
  return {
    design: makeMesh(rgbToHex(...ground), stack.map(({ x, y, size, colour }) => makeBlob(rgbToHex(...colour), Math.round(x), Math.round(y), Math.round(size)))),
    match: spread < 1e-3 * points.total ? 1 : Math.max(0, 1 - error / spread),
  };
}
