import { describe, expect, it } from "vitest";
import { hexToRgb, rgbToOklab } from "./color";
import { meshLayers } from "./designs";
import { makeLayer, makeStop } from "./gradient";
import { type Pixels, readGradient, readMesh } from "./picture";
import { rasterize } from "./raster";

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
