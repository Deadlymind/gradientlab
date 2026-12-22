/** Lamps never stand on a word. How long the words are depends on the language and the screen, so the light looks. */
import type { Place } from "./scene";

export type Box = { left: number; top: number; right: number; bottom: number };
/** The light in pixels, and what lies on it. */
export type Floor = { width: number; height: number; taken: readonly Box[] };

/** Half a lamp and a little air. */
const AIR = 36;
const between = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));

/** The same places where all of them are free. Otherwise all lamps move up or down together, or each takes the nearest free spot. */
export function stepAside(places: readonly Place[], { width, height, taken }: Floor): readonly Place[] {
  const apart = (a: Place, b: Place) => Math.hypot(((a.x - b.x) * width) / 100, ((a.y - b.y) * height) / 100);
  const free = ({ x, y }: Place) => {
    const [left, top] = [(x * width) / 100, (y * height) / 100];
    const inside = left >= AIR - 6 && left <= width - AIR + 6 && top >= AIR && top <= height - AIR;
    return inside && taken.every((box) => Math.hypot(left - between(left, box.left, box.right), top - between(top, box.top, box.bottom)) >= AIR);
  };
  if (places.every(free)) return places;
  for (let step = 1; step <= 40; step++)
    for (const by of [-step, step]) {
      const moved = places.map(({ x, y }) => ({ x, y: y + by }));
      if (moved.every(free)) return moved;
    }
  const standing: Place[] = [];
  for (const wanted of places) {
    let [best, least] = [wanted, Infinity];
    for (let x = 2; x <= 98; x++)
      for (let y = 2; y <= 98; y++) {
        const spot = { x, y };
        const way = apart(spot, wanted);
        if (way < least && free(spot) && standing.every((other) => apart(spot, other) >= 2 * AIR)) [best, least] = [spot, way];
      }
    standing.push(best);
  }
  return standing;
}
