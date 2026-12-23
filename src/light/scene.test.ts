import { describe, expect, it } from "vitest";
import { AA, coloursBelow, strayOf, worstContrast } from "@/engine/contrast";
import { meshLayers } from "@/engine/designs";
import { type Hour, PLACES, SCENES, driftedPlaces, sceneMesh } from "./scene";

/** The same "random" places on every run. */
function dice(seed: number) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

describe("the light of the site", () => {
  it.each(["light", "dark"] as Hour[])("keeps the headline readable wherever the lamps are put (%s)", (hour) => {
    const roll = dice(7);
    let worst = Infinity;
    for (let round = 0; round < 250; round++) {
      const mesh = sceneMesh(hour, PLACES.wide.map(() => ({ x: roll() * 100, y: roll() * 100 })));
      worst = Math.min(worst, worstContrast({ color: SCENES[hour].text }, coloursBelow({ layers: meshLayers(mesh), base: mesh.base }, 1440, 900, undefined, 240), undefined, strayOf(4)));
    }
    expect(worst).toBeGreaterThan(AA);
  });

  it("sends every lamp to the place of another one, so that none of them ends on a word", () => {
    expect(driftedPlaces(PLACES.wide)).toEqual([
      { x: 94, y: 17 },
      { x: 42, y: 70 },
      { x: 7, y: 86 },
      { x: 88, y: 46 },
    ]);
    // On a phone they stand in a band. Whoever goes from one place in it to another one stays in it.
    const heights = PLACES.narrow.map(({ y }) => y);
    for (const { y } of driftedPlaces(PLACES.narrow)) expect(y >= Math.min(...heights) && y <= Math.max(...heights)).toBe(true);
  });
});
