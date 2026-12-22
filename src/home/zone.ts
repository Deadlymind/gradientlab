/** How much of its strength a colour keeps on the way to another one. */
import { type Space, chroma, mixColors } from "@/engine/color";

export const WAYS: readonly Space[] = ["srgb", "oklab", "oklch"];
export const WAY_NAMES: Record<Space, string> = { srgb: "sRGB", oklab: "OKLAB", oklch: "OKLCH" };

/** The colour at `t`, from 0 to 1, and its strength compared with what the two ends would give there. */
export function onTheWay(from: string, to: string, t: number, space: Space): { hex: string; strength: number } {
  const { hex } = mixColors({ hex: from, alpha: 1 }, { hex: to, alpha: 1 }, t, space);
  const expected = chroma(from) * (1 - t) + chroma(to) * t;
  // Between two greys there is nothing to lose.
  return { hex, strength: expected < 0.004 ? 1 : Math.min(1, chroma(hex) / expected) };
}

const STEPS = 56;

/** A ribbon that is as thick as its colour is strong, as a `clip-path`. */
export function ribbon(from: string, to: string, space: Space): string {
  const half = Array.from({ length: STEPS + 1 }, (_, i) => (onTheWay(from, to, i / STEPS, space).strength * 100) / 2);
  const point = (i: number, y: number) => `${Math.round((i / STEPS) * 1000) / 10}% ${Math.round(y * 10) / 10}%`;
  // Never quite nothing: a hair stays to show where the colour is gone.
  const thick = half.map((h) => Math.max(0.8, h));
  return `polygon(${[...thick.map((h, i) => point(i, 50 - h)), ...thick.map((h, i) => point(i, 50 + h)).reverse()].join(",")})`;
}

/** The place where the way through this space is weakest, from 0 to 1. */
export function weakest(from: string, to: string, space: Space): { t: number; strength: number } {
  let least = { t: 0.5, strength: 1 };
  for (let i = 0; i <= STEPS; i++) {
    const { strength } = onTheWay(from, to, i / STEPS, space);
    if (strength < least.strength) least = { t: i / STEPS, strength };
  }
  return least;
}

export const PAIRS: readonly (readonly [string, string])[] = [
  ["#ff5a1f", "#1f8bff"],
  ["#7b2fff", "#ffd400"],
  ["#ff3b30", "#00c2c7"],
  ["#ff3d8b", "#00b86b"],
];
