import { describe, expect, it } from "vitest";
import { AA, coloursBelow, worstContrast } from "@/engine/contrast";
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
      worst = Math.min(worst, worstContrast({ color: SCENES[hour].text }, coloursBelow({ layers: meshLayers(mesh), base: mesh.base }, 1440, 900, undefined, 240)));
    }
    expect(worst).toBeGreaterThan(AA);
  });

  it("drifts inside the picture", () => {
    for (const [room, places] of Object.entries(PLACES)) {
      const end = driftedPlaces(places, room === "narrow");
      expect(end).not.toEqual(places);
      for (const { x, y } of end) for (const v of [x, y]) expect(v >= 6 && v <= 94).toBe(true);
    }
  });

  it("goes sideways on a narrow screen, so that no lamp crosses the words above or the plate below", () => {
    expect(driftedPlaces(PLACES.narrow, true)).toEqual([
      { x: 63, y: 57 },
      { x: 88, y: 61 },
      { x: 37, y: 61 },
      { x: 12, y: 55 },
    ]);
  });
});
