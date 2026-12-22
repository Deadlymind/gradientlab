import { describe, expect, it } from "vitest";
import { type Box, stepAside } from "./aside";
import { PLACES, PLACES_RTL, type Place } from "./scene";

/** How many pixels are between the rim of a lamp and the nearest thing on the light. */
const gap = ({ x, y }: Place, width: number, height: number, taken: readonly Box[]) =>
  Math.min(...taken.map((box) => Math.hypot(Math.max(box.left - (x * width) / 100, 0, (x * width) / 100 - box.right), Math.max(box.top - (y * height) / 100, 0, (y * height) / 100 - box.bottom)))) - 28;

describe("lamps step aside", () => {
  it("only when they have to", () => {
    const words: Box = { left: 50, top: 100, right: 700, bottom: 300 };
    expect(stepAside(PLACES.wide, { width: 1440, height: 900, taken: [words] })).toBe(PLACES.wide);
  });

  it("and stay together when there is room for all of them", () => {
    const [words, plate]: [Box, Box] = [{ left: 20, top: 84, right: 300, bottom: 240 }, { left: 0, top: 465, right: 320, bottom: 800 }];
    const moved = stepAside(PLACES.narrow, { width: 320, height: 800, taken: [words, plate] });
    const by = moved[0].y - PLACES.narrow[0].y;
    expect(by).toBeLessThan(0);
    expect(moved).toEqual(PLACES.narrow.map(({ x, y }) => ({ x, y: y + by })));
    for (const place of moved) expect(gap(place, 320, 800, [words, plate])).toBeGreaterThan(0);
  });

  it("each for itself when only some of them are in the way", () => {
    const taken: Box[] = [
      { left: 60, top: 90, right: 1210, bottom: 420 },
      { left: 700, top: 366, right: 1280, bottom: 720 },
    ];
    for (const places of [PLACES.wide, PLACES_RTL.wide]) {
      const moved = stepAside(places, { width: 1280, height: 720, taken });
      moved.forEach((place, i) => {
        expect(gap(place, 1280, 720, taken)).toBeGreaterThan(0);
        for (const other of moved.slice(0, i)) expect(Math.hypot((place.x - other.x) * 12.8, (place.y - other.y) * 7.2)).toBeGreaterThan(56);
      });
    }
  });

  it("nowhere when everything is taken", () => {
    expect(stepAside(PLACES.wide, { width: 400, height: 400, taken: [{ left: 0, top: 0, right: 400, bottom: 400 }] })).toEqual(PLACES.wide);
  });
});
