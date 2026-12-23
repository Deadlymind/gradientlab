import { describe, expect, it } from "vitest";
import { fromSpace, mixSpace, toSpace } from "./color";
import { type GradientLayer, makeLayer, makeStop } from "./gradient";
import { layersToSvg } from "./svg";

type Written = { at: number; rgb: number[]; alpha: number };
/** The stops of a drawing of 1000 pixels, whose gradient runs from left to right. */
const written = (layer: GradientLayer): Written[] =>
  [...(layersToSvg([layer], 1000, 10) ?? "").matchAll(/offset="([\d.]+)" stop-color="#(\w{6})"(?: stop-opacity="([\d.]+)")?/g)].map(([, at, hex, alpha = "1"]) => ({
    at: Number(at),
    rgb: [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)),
    alpha: Number(alpha),
  }));

/** How far the drawing is off at its worst place, in steps of 255, when it is blended as SVG does it: colour and opacity each on its own. */
function furthest(layer: GradientLayer): number {
  const stops = written(layer);
  let worst = 0;
  for (let x = 0; x <= 1; x += 1 / 3000) {
    const next = layer.stops.findIndex((stop) => stop.pos / 100 >= x);
    const [p, q] = next > 0 ? [layer.stops[next - 1], layer.stops[next]] : [layer.stops.at(next)!, layer.stops.at(next)!];
    const t = p === q ? 0 : (x * 100 - p.pos) / (q.pos - p.pos);
    const want = fromSpace(mixSpace(toSpace(p.color, p.alpha, layer.space), toSpace(q.color, q.alpha, layer.space), t, layer.space, layer.hue), layer.space);
    const after = stops.findIndex((stop) => stop.at >= x);
    const [v, w] = after > 0 ? [stops[after - 1], stops[after]] : [stops.at(after)!, stops.at(after)!];
    const u = v === w ? 0 : (x - v.at) / (w.at - v.at);
    const alpha = v.alpha + (w.alpha - v.alpha) * u;
    worst = Math.max(worst, ...[0, 1, 2].map((c) => Math.abs(want[c] * want[3] - (v.rgb[c] + (w.rgb[c] - v.rgb[c]) * u) * alpha)));
  }
  return worst;
}

describe("a gradient as an SVG drawing", () => {
  const wheel = [makeStop("#ff3d8b", 5), { ...makeStop("#0a84ff", 60), alpha: 0.7 }, makeStop("#ffd000", 95)];

  it("has the colours that a browser shows, whichever way they are blended", () => {
    for (const hue of ["shorter", "longer", "increasing", "decreasing"] as const) expect(furthest(makeLayer({ angle: 90, space: "oklch", hue, stops: wheel }))).toBeLessThan(2.1);
    expect(furthest(makeLayer({ angle: 90, space: "oklab", stops: wheel }))).toBeLessThan(2.1);
    // Once around the whole wheel, from a colour to the same colour.
    expect(furthest(makeLayer({ angle: 90, space: "oklch", hue: "longer", stops: [makeStop("#ff3d8b", 0), makeStop("#ff3d8b", 100)] }))).toBeLessThan(2.1);
    // CSS lets red fade away without going dark. Colour and opacity each on its own would pass through violet.
    expect(furthest(makeLayer({ angle: 90, stops: [makeStop("#ff0000", 0), { ...makeStop("#0000ff", 100), alpha: 0 }] }))).toBeLessThan(2.1);
  });

  it("gets further stops only where they show", () => {
    expect(written(makeLayer({ angle: 90 }))).toHaveLength(2);
    expect(written(makeLayer({ angle: 90, stops: [{ ...makeStop("#ff0000", 0), alpha: 0.2 }, { ...makeStop("#ff0000", 100), alpha: 0.9 }] }))).toHaveLength(2);
    // Greys of the same kind are blended almost as in RGB, a turn of the hue is not.
    const [grey, turn] = [["#ffffff", "#000000"], ["#ff3d8b", "#0a84ff"]].map(([a, b]) => written(makeLayer({ angle: 90, space: "oklch", stops: [makeStop(a, 0), makeStop(b, 100)] })).length);
    expect(grey).toBeLessThan(turn);
    expect(written(makeLayer({ angle: 90, space: "oklch", hue: "longer", stops: wheel })).length).toBeLessThan(200);
  });
});
