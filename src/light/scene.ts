/** The light of the site itself: four lamps on a ground, once for the day and once for the night. */
import { type MeshDesign, makeMesh } from "@/engine/designs";

export type Place = { x: number; y: number };
export type Hour = "light" | "dark";
export type Room = "wide" | "narrow";

/**
 * All lamps of an hour are about as light as each other. That is why the headline stays readable wherever they
 * are put; scene.test.ts tries hundreds of places.
 */
export const SCENES: Record<Hour, { base: string; text: string; lamps: readonly [string, string, string, string] }> = {
  light: { base: "#ffd2b0", text: "#1b1430", lamps: ["#ffe08a", "#ff8066", "#d18cff", "#7fc8ff"] },
  dark: { base: "#150b33", text: "#ffffff", lamps: ["#c8440f", "#b01e6b", "#5b2bd6", "#0a6f96"] },
};
/** How far each lamp reaches. */
export const REACH = [57, 62, 61, 68] as const;
/** Where they stand before anybody touches them: never on a word, on a wide and on a narrow screen. */
export const PLACES: Record<Room, readonly Place[]> = {
  wide: [
    { x: 42, y: 70 },
    { x: 7, y: 86 },
    { x: 88, y: 46 },
    { x: 94, y: 17 },
  ],
  narrow: [
    { x: 37, y: 57 },
    { x: 12, y: 61 },
    { x: 63, y: 61 },
    { x: 88, y: 55 },
  ],
};
const mirror = (places: readonly Place[]): readonly Place[] => places.map(({ x, y }) => ({ x: 100 - x, y }));
/** The same for languages that run from right to left, where the words and the plate change sides. */
export const PLACES_RTL: Record<Room, readonly Place[]> = { wide: mirror(PLACES.wide), narrow: mirror(PLACES.narrow) };
/** Up to this width the plate with the code lies below the lamps instead of beside them. */
export const NARROW = "(max-width: 860px)";

export function sceneMesh(hour: Hour, places: readonly Place[]): MeshDesign {
  const { base, lamps } = SCENES[hour];
  return makeMesh(
    base,
    lamps.map((color, i) => ({ id: `lamp-${i + 1}`, color, alpha: 1, size: REACH[i], ...places[i] })),
  );
}

/**
 * The other end of the movement on the home page: every lamp goes on by a third of a turn around the middle. On a
 * narrow screen the light turns over from left to right. There the lamps have a band between the words and the
 * plate, and going sideways they never leave it.
 */
export function driftedPlaces(places: readonly Place[], narrow = false): Place[] {
  if (narrow) return places.map(({ x, y }) => ({ x: Math.round((100 - x) * 10) / 10, y }));
  const keep = (v: number) => Math.round(Math.min(94, Math.max(6, v)) * 10) / 10;
  const turn = (Math.PI * 2) / 3;
  return places.map(({ x, y }) => ({ x: keep(50 + (x - 50) * Math.cos(turn) - (y - 50) * Math.sin(turn)), y: keep(50 + (x - 50) * Math.sin(turn) + (y - 50) * Math.cos(turn)) }));
}

const colours = (hour: Hour) => [`--ground:${SCENES[hour].base}`, `--on-light:${SCENES[hour].text}`, ...SCENES[hour].lamps.map((color, i) => `--lamp-${i + 1}:${color}`)].join(";");
const places = (all: readonly Place[]) => all.map(({ x, y }, i) => `--lamp-${i + 1}-x:${x}%;--lamp-${i + 1}-y:${y}%`).join(";");

/** The scene as CSS, so that it shows before any script runs, in the right hour and for the right screen. */
export const SCENE_CSS = `${REACH.map((_, i) => `@property --lamp-${i + 1}-size{syntax:"<percentage>";inherits:true;initial-value:0%}`).join("")}
.dawn{${colours("light")};${places(PLACES.wide)};${REACH.map((size, i) => `--lamp-${i + 1}-size:${size}%`).join(";")};color:var(--on-light);background-color:var(--ground);background-image:${REACH.map((_, i) => `radial-gradient(at var(--lamp-${i + 1}-x) var(--lamp-${i + 1}-y),var(--lamp-${i + 1}) 0%,transparent var(--lamp-${i + 1}-size))`).join(",")}}
.dark .dawn{${colours("dark")}}
[dir="rtl"] .dawn{${places(PLACES_RTL.wide)}}
@media ${NARROW}{.dawn{${places(PLACES.narrow)}}[dir="rtl"] .dawn{${places(PLACES_RTL.narrow)}}}`;
