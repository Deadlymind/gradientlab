import { describe, expect, it } from "vitest";
import { hexToRgb, rgbToOklab } from "./color";
import { meshLayers } from "./designs";
import { makeLayer, makeStop } from "./gradient";
import { type Pixels, readGradient, readMesh } from "./picture";
import { rasterize } from "./raster";

/** A picture from a rule that gives RGBA for every place. */
const dotted = (width: number, height: number, colour: (x: number, y: number) => number[]): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(colour(x, y), (y * width + x) * 4);
  return { width, height, data };
};
const NOTHING = [0, 0, 0, 0];
const drawn = (width: number, height: number, ...args: [ReturnType<typeof makeLayer>[], string?]): Pixels => ({ width, height, data: rasterize(args[0], width, height, args[1]) });
const apart = (a: string, b: string) => {
  const [x, y] = [a, b].map((hex) => rgbToOklab(...hexToRgb(hex)));
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

describe("a gradient from a picture", () => {
  it("finds the gradient that the picture was drawn with", () => {
    const picture = drawn(80, 50, [makeLayer({ angle: 120, space: "oklab", stops: [makeStop("#2b1055", 0), makeStop("#e8505b", 40), makeStop("#ffd98a", 100)] })]);
    const reading = readGradient(picture);
    expect(reading?.angle).toBe(120);
    expect(reading?.match).toBeGreaterThan(0.985);
    const stops = reading?.design.layers[0].stops ?? [];
    expect(stops).toHaveLength(3);
    expect(Math.abs(stops[1].pos - 40)).toBeLessThanOrEqual(3);
    ["#2b1055", "#e8505b", "#ffd98a"].forEach((colour, i) => expect(apart(stops[i].color, colour)).toBeLessThan(0.04));
  });

  it("reads from the top and from the left, never backwards", () => {
    expect(readGradient(drawn(40, 40, [makeLayer({ angle: 0, stops: [makeStop("#000000", 0), makeStop("#ffffff", 100)] })]))?.angle).toBe(180);
    expect(readGradient(drawn(40, 40, [makeLayer({ angle: 270, stops: [makeStop("#000000", 0), makeStop("#ffffff", 100)] })]))?.angle).toBe(90);
  });

  it("gives as many stops as asked for, in order", () => {
    const picture = drawn(60, 60, [makeLayer({ angle: 180, stops: ["#ff0000", "#00aa00", "#ffff00", "#0000ff", "#ffffff"].map((c, i) => makeStop(c, i * 25)) })]);
    for (const count of [3, 4, 5] as const) {
      const places = readGradient(picture, count)?.design.layers[0].stops.map((s) => s.pos) ?? [];
      expect(places).toHaveLength(count);
      expect(places[0]).toBe(0);
      expect(places[count - 1]).toBe(100);
      expect([...places].sort((a, b) => a - b)).toEqual(places);
    }
    expect(readGradient(picture)?.design.layers[0].stops).toHaveLength(5);
  });

  it("does not count what cannot be seen", () => {
    // The right half is transparent, but holds green underneath.
    const data = new Uint8ClampedArray(40 * 40 * 4);
    for (let i = 0; i < 1600; i++) data.set(i % 40 < 20 ? [200, Math.round(((Math.floor(i / 40) + 0.5) / 40) * 255), 0, 255] : [0, 255, 0, 0], i * 4);
    const stops = readGradient({ width: 40, height: 40, data })?.design.layers[0].stops ?? [];
    expect(stops.every((stop) => hexToRgb(stop.color)[0] > 150)).toBe(true);
    expect(readGradient({ width: 4, height: 4, data: new Uint8ClampedArray(64) })).toBeNull();
    expect(readMesh({ width: 4, height: 4, data: new Uint8ClampedArray(64) })).toBeNull();
  });

  it("copes with one colour and with a single pixel", () => {
    const plain = readGradient(drawn(30, 20, [], "#336699"));
    expect(plain?.match).toBe(1);
    expect(plain?.angle).toBe(180);
    for (const stop of plain?.design.layers[0].stops ?? []) expect(apart(stop.color, "#336699")).toBeLessThan(0.005);
    const dot = readGradient(drawn(1, 1, [], "#ff0000"));
    expect(dot?.design.layers[0].stops.map((s) => s.pos)).toEqual([0, 50, 100]);
  });

  it.each([
    ["at the lower end", (x: number, y: number) => y >= 82],
    ["at the upper end", (x: number, y: number) => y < 2],
    ["at the right end", (x: number) => x >= 82],
    ["in one corner", (x: number, y: number) => x === 83 && y === 83],
  ])("knows only the colours that can be seen, also when they are a strip %s", (_, seen) => {
    const stops = readGradient(dotted(84, 84, (x, y) => (seen(x, y) ? [255, 90, 0, 255] : NOTHING)))?.design.layers[0].stops ?? [];
    expect(stops.map(({ color, pos }) => [color, pos])).toEqual([["#ff5a00", 0], ["#ff5a00", 50], ["#ff5a00", 100]]);
  });

  it("finds two colours in a strip", () => {
    const reading = readGradient(dotted(84, 84, (x, y) => (y < 82 ? NOTHING : x < 42 ? [255, 90, 0, 255] : [0, 90, 255, 255])));
    expect(reading?.angle).toBe(90);
    expect(reading?.design.layers[0].stops.map((stop) => stop.color)).toEqual(["#ff5a00", "#ff5a00", "#005aff", "#005aff"]);
  });

  it.each([2, 3, 5, 16])("finds the direction in a picture of %i × the same number of pixels", (size) => {
    const reading = readGradient(dotted(size, size, (x) => [255 - (x * 255) / (size - 1), 0, (x * 255) / (size - 1), 255]));
    const stops = reading?.design.layers[0].stops ?? [];
    expect([reading?.angle, stops[0].color, stops[stops.length - 1].color]).toEqual([90, "#ff0000", "#0000ff"]);
  });

  it.each([
    ["two halves of a disc", dotted(84, 84, (x, y) => (Math.hypot(x - 41.5, y - 41.5) > 30 ? NOTHING : x < 42 ? [230, 30, 90, 255] : [20, 200, 180, 255]))],
    ["three bands", dotted(48, 48, (_, y) => (y < 16 ? [40, 20, 90, 255] : y < 32 ? [250, 120, 60, 255] : [255, 220, 120, 255]))],
    ["a grey ring", dotted(84, 84, (x, y) => (Math.abs(Math.hypot(x - 42, y - 42) - 25) < 3 ? [20, 20, 20, 255] : [255, 255, 255, 255]))],
  ])("says how much of %s the offered gradient gives back", (_, picture) => {
    const reading = readGradient(picture, 3);
    const { data, width, height } = picture;
    // The gradient lies on the part that can be seen.
    const seen = Array.from({ length: width * height }, (_, i) => i).filter((i) => data[i * 4 + 3]);
    const [columns, rows] = [seen.map((i) => i % width), seen.map((i) => Math.floor(i / width))];
    const [left, top] = [Math.min(...columns), Math.min(...rows)];
    const [wide, high] = [Math.max(...columns) - left + 1, Math.max(...rows) - top + 1];
    const paint = rasterize(reading?.design.layers ?? [], wide, high, "#ffffff");
    const found = seen.map((i, n) => {
      const at = ((rows[n] - top) * wide + columns[n] - left) * 4;
      const real = rgbToOklab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      return { real, shown: rgbToOklab(paint[at], paint[at + 1], paint[at + 2]), weight: 0.4 + Math.min(1, Math.hypot(real[1], real[2]) / 0.12) };
    });
    const all = found.reduce((sum, { weight }) => sum + weight, 0);
    const mean = [0, 1, 2].map((c) => found.reduce((sum, { real, weight }) => sum + (real[c] * weight) / all, 0));
    const apart = (of: (one: (typeof found)[number], c: number) => number) => found.reduce((sum, one) => sum + one.weight * [0, 1, 2].reduce((square, c) => square + (one.real[c] - of(one, c)) ** 2, 0), 0);
    const share = 1 - apart((one, c) => one.shown[c]) / apart((_, c) => mean[c]);
    expect(Math.abs((reading?.match ?? 0) - Math.max(0, share))).toBeLessThan(0.025);
  });
});

describe("a mesh from a picture", () => {
  it("puts the colours where they are in the picture", () => {
    const width = 40;
    const height = 30;
    const data = new Uint8ClampedArray(width * height * 4);
    const corners = [[230, 60, 60], [60, 170, 90], [60, 90, 230], [240, 210, 80]];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...corners[(y < 15 ? 0 : 2) + (x < 20 ? 0 : 1)], 255], (y * width + x) * 4);
    const reading = readMesh({ width, height, data }, 6);
    expect(reading?.match).toBeGreaterThan(0.75);
    const design = reading?.design;
    if (!design) throw new Error("no mesh");
    const again = rasterize(meshLayers(design), width, height, design.base);
    [[8, 6], [32, 6], [8, 24], [32, 24]].forEach(([x, y], n) => {
      const seen = [0, 1, 2].map((c) => again[(y * width + x) * 4 + c]);
      const nearest = corners.map((corner) => Math.hypot(...corner.map((v, c) => v - seen[c])));
      expect(nearest.indexOf(Math.min(...nearest))).toBe(n);
    });
  });

  it("is always the same for the same picture", () => {
    const picture = drawn(30, 20, [makeLayer({ type: "radial", x: 30, y: 40, stops: [makeStop("#ffd98a", 0), makeStop("#3a2576", 100)] })]);
    const read = () => readMesh(picture)?.design.blobs.map(({ x, y, size, color }) => [x, y, size, color]);
    expect(read()).toEqual(read());
  });
});
