import { describe, expect, it } from "vitest";
import { type GradientLayer, MAX_STOPS, makeLayer, makeStop, sortedStops } from "./gradient";
import { addStop, canMirror, mirrorStops, removeStop, reverseStops, spaceEvenly, swapStops } from "./stops";

const layer = makeLayer({ stops: [makeStop("#ff0000", 0), makeStop("#00ff00", 20, 0.5), makeStop("#0000ff", 100)] });
const read = (l: GradientLayer) => sortedStops(l).map((s) => [s.color, s.pos]);

describe("stops", () => {
  it("reverse keeps the distances", () => expect(read(reverseStops(layer))).toEqual([["#0000ff", 0], ["#00ff00", 80], ["#ff0000", 100]]));
  it("reverse twice is the start again", () => expect(read(reverseStops(reverseStops(layer)))).toEqual(read(layer)));
  it("space evenly keeps the order", () => expect(read(spaceEvenly(layer))).toEqual([["#ff0000", 0], ["#00ff00", 50], ["#0000ff", 100]]));
  it("mirror goes there and back", () => expect(read(mirrorStops(layer))).toEqual([["#ff0000", 0], ["#00ff00", 10], ["#0000ff", 50], ["#00ff00", 90], ["#ff0000", 100]]));
  it("mirror keeps a flat piece in the middle when the last stop comes early", () =>
    expect(read(mirrorStops(makeLayer({ stops: [makeStop("#ff0000", 0), makeStop("#0000ff", 80)] })))).toEqual([["#ff0000", 0], ["#0000ff", 40], ["#0000ff", 60], ["#ff0000", 100]]));
  it("mirror stops before there are too many", () => {
    const full = makeLayer({ stops: Array.from({ length: 21 }, (_, i) => makeStop("#ff0000", i * 5)) });
    expect(canMirror(full)).toBe(false);
    expect(mirrorStops(full)).toBe(full);
    expect(MAX_STOPS).toBe(40);
  });
  it("swap trades colour and opacity with the next stop, the last one with the one before", () => {
    const swapped = swapStops(layer, layer.stops[0].id);
    expect(swapped.stops.map((s) => [s.color, s.alpha, s.pos])).toEqual([["#00ff00", 0.5, 0], ["#ff0000", 1, 20], ["#0000ff", 1, 100]]);
    expect(read(swapStops(layer, layer.stops[2].id))).toEqual([["#ff0000", 0], ["#0000ff", 20], ["#00ff00", 100]]);
  });
  it("a new stop takes the colour that is there", () => expect(addStop(makeLayer({ stops: [makeStop("#000000", 0), makeStop("#ffffff", 100)] }), 50).stop).toMatchObject({ color: "#808080", pos: 50 }));
  it("two stops are the least", () => {
    const two = removeStop(layer, layer.stops[0].id);
    expect(two.stops).toHaveLength(2);
    expect(removeStop(two, two.stops[0].id)).toBe(two);
  });
});
