import { describe, expect, it } from "vitest";
import { type GradientLayer, makeLayer, makeStop } from "./gradient";
import { GRADIENT_PRESETS, presetDesign } from "./presets";
import { painter, paintRows, rasterize, veiled } from "./raster";

const at = (pixels: Uint8ClampedArray, width: number, x: number, y: number) => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
const ramp = (a: string, b: string, more: Partial<GradientLayer> = {}) => makeLayer({ angle: 90, stops: [makeStop(a, 0), makeStop(b, 100)], ...more });

describe("the colour of a point", () => {
  it("runs from left to right at 90 degrees", () => {
    const pixels = rasterize([ramp("#000000", "#ffffff")], 256, 1);
    // The middle of pixel x lies at (x + 0.5) / 256.
    expect(at(pixels, 256, 0, 0)).toEqual([0, 0, 0, 255]);
    expect(at(pixels, 256, 128, 0)[0]).toBe(Math.round((128.5 / 256) * 255));
    expect(at(pixels, 256, 255, 0)[0]).toBe(Math.round((255.5 / 256) * 255));
  });

  it("starts at the top with 180 degrees and at the bottom with 0", () => {
    expect(at(rasterize([ramp("#ff0000", "#0000ff", { angle: 180 })], 1, 100), 1, 0, 0)[0]).toBeGreaterThan(250);
    expect(at(rasterize([ramp("#ff0000", "#0000ff", { angle: 0 })], 1, 100), 1, 0, 0)[0]).toBeLessThan(5);
  });

  it("reaches the corners exactly at 45 degrees, as CSS defines the length of the line", () => {
    const paint = painter([ramp("#000000", "#ffffff", { angle: 45 })], 200, 100);
    const out = new Float64Array(4);
    paint(0, 100, out);
    expect(out[0]).toBeCloseTo(0, 6);
    paint(200, 0, out);
    expect(out[0]).toBeCloseTo(255, 6);
  });

  it("keeps hard edges hard, to the pixel", () => {
    const stripes = presetDesign({ name: "", css: "linear-gradient(90deg, #000000 0%, #000000 50%, #ffffff 50%, #ffffff 100%)" });
    const row = rasterize(stripes.layers, 5000, 1);
    expect(at(row, 5000, 2499, 0)).toEqual([0, 0, 0, 255]);
    expect(at(row, 5000, 2500, 0)).toEqual([255, 255, 255, 255]);
    expect(new Set([...row].filter((_, i) => i % 4 === 0)).size).toBe(2);
  });

  it("repeats a tile measured in pixels", () => {
    const stripes = presetDesign({ name: "", css: "repeating-linear-gradient(90deg, #000000 0px, #000000 10px, #ffffff 10px, #ffffff 20px)" });
    const row = rasterize(stripes.layers, 60, 1);
    expect([0, 9, 10, 19, 20, 29, 30, 59].map((x) => at(row, 60, x, 0)[0])).toEqual([0, 0, 255, 255, 0, 0, 255, 255]);
  });

  it("puts the four slices of a pie where they belong", () => {
    const pie = presetDesign({ name: "", css: "conic-gradient(#ff0000 0% 25%, #00ff00 25% 50%, #0000ff 50% 75%, #ffff00 75% 100%)" });
    const pixels = rasterize(pie.layers, 40, 40);
    expect([at(pixels, 40, 30, 10), at(pixels, 40, 30, 30), at(pixels, 40, 10, 30), at(pixels, 40, 10, 10)].map((c) => c.slice(0, 3))).toEqual([
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 0],
    ]);
  });

  it("ends a radial gradient at the farthest corner", () => {
    const paint = painter([ramp("#000000", "#ffffff", { type: "radial", x: 25, y: 50 })], 400, 200);
    const out = new Float64Array(4);
    paint(400, 200, out);
    expect(out[0]).toBeCloseTo(255, 6);
    // Half way along the axis of an ellipse whose radius is 300 times the square root of two.
    paint(100 + 150 * Math.SQRT2, 100, out);
    expect(out[0]).toBeCloseTo(127.5, 6);
  });

  it("lays a see-through layer over the one below, as worked out by hand", () => {
    const veil = makeLayer({ stops: [makeStop("#ffffff", 0, 0.25), makeStop("#ffffff", 100, 0.25)] });
    const solid = makeLayer({ stops: [makeStop("#204060", 0), makeStop("#204060", 100)] });
    // 0.25 * 255 + 0.75 * 32, 64 and 96.
    expect(at(rasterize([veil, solid], 1, 1), 1, 0, 0)).toEqual([88, 112, 136, 255]);
    expect(at(rasterize([veil], 1, 1), 1, 0, 0)).toEqual([255, 255, 255, 64]);
    expect(at(rasterize([veil], 1, 1, "#204060"), 1, 0, 0)).toEqual([88, 112, 136, 255]);
  });

  it("puts the veil over everything", () => {
    const solid = makeLayer({ stops: [makeStop("#ffffff", 0), makeStop("#ffffff", 100)] });
    expect(at(rasterize(veiled([solid], { color: "#000000", alpha: 0.4 }), 1, 1), 1, 0, 0)).toEqual([153, 153, 153, 255]);
    expect(veiled([solid], { color: "#000000", alpha: 0 })).toEqual([solid]);
  });

  it("fades to transparent without a grey edge", () => {
    const row = rasterize([makeLayer({ angle: 90, stops: [makeStop("#ff0000", 0, 1), makeStop("#000000", 100, 0)] })], 100, 1);
    expect(at(row, 100, 60, 0).slice(0, 3)).toEqual([255, 0, 0]);
  });
});

describe("dithering", () => {
  const faint = [ramp("#202020", "#282828")];

  it("leaves flat colours exactly as they are", () => {
    const flat = rasterize([ramp("#1b1430", "#1b1430")], 64, 64, undefined, true);
    for (let i = 0; i < flat.length; i += 4) expect([flat[i], flat[i + 1], flat[i + 2], flat[i + 3]]).toEqual([27, 20, 48, 255]);
  });

  it("breaks up the stripes of a faint gradient", () => {
    const edges = (dither: boolean) => {
      const pixels = rasterize(faint, 512, 8, undefined, dither);
      let changes = 0;
      for (let x = 1; x < 512; x++) if (pixels[x * 4] !== pixels[(x - 1) * 4]) changes++;
      return changes;
    };
    expect(edges(false)).toBe(8);
    expect(edges(true)).toBeGreaterThan(150);
  });

  it("is right on average where plain rounding is not", () => {
    const width = 64;
    const height = 64;
    const paint = painter([ramp("#202020", "#212121")], width, height);
    const mean = (dither: boolean, from: number) => {
      const pixels = paintRows(paint, width, 0, height, dither);
      let sum = 0;
      for (let y = 0; y < height; y++) for (let x = from; x < from + 16; x++) sum += pixels[(y * width + x) * 4];
      return sum / (height * 16);
    };
    // Columns 16 to 31 lie at 3/8 of the way from 32 to 33.
    expect(Math.abs(mean(true, 16) - 32.375)).toBeLessThan(0.03);
    expect(mean(false, 16)).toBe(32);
  });

  it("gives the same picture in strips as in one piece", () => {
    const { layers } = presetDesign(GRADIENT_PRESETS[0]);
    const whole = rasterize(layers, 40, 30, undefined, true);
    const paint = painter(layers, 40, 30);
    expect([...paintRows(paint, 40, 0, 11, true), ...paintRows(paint, 40, 11, 30, true)]).toEqual([...whole]);
  });
});
